/**
 * web-labs :: 08-business-logic :: Inventory/Resource Exhaustion — Hard
 *
 * TicketBooking's main reserve endpoint genuinely checks availability
 * and expires holds after a short TTL — both earlier tricks are
 * closed there. A newer waitlist feature lets anyone register
 * interest for any quantity (reasonable — a waitlist isn't backed by
 * real inventory yet) and converts a waitlist entry into a real
 * reservation once called... without re-checking whether that many
 * tickets are still actually available.
 *
 * 🚨 VULNERABLE: POST /api/waitlist/:id/convert blindly trusts the
 * quantity recorded at waitlist signup time, however large.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16603;
const HOST = process.env.HOST || '0.0.0.0';

let available = 20;
const TOTAL = 20;
const MAX_PER_REQUEST = 4;
const RESERVATION_TTL_MS = 2000; // short, so the lab is quick to test
const reservations = [];
const waitlist = [];
let nextWaitlistId = 1;

function releaseExpired() {
  const now = Date.now();
  for (let i = reservations.length - 1; i >= 0; i--) {
    if (reservations[i].expiresAt <= now) {
      available += reservations[i].quantity;
      reservations.splice(i, 1);
    }
  }
}

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🎫 TicketBooking — Inventory Exhaustion (Hard)</h1>
    <p>${TOTAL} tickets, max ${MAX_PER_REQUEST}/request, holds expire in 2s. Also: POST /api/waitlist/join {"quantity":n} and POST /api/waitlist/:id/convert</p>
  </body></html>`);
});

app.get('/api/inventory', (req, res) => {
  releaseExpired();
  res.json({ available, total: TOTAL });
});

// ✅ genuinely checked AND genuinely expiring now.
app.post('/api/reserve', (req, res) => {
  releaseExpired();
  const quantity = Number((req.body && req.body.quantity) || 0);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > MAX_PER_REQUEST) {
    return res.status(400).json({ error: `quantity must be between 1 and ${MAX_PER_REQUEST}` });
  }
  if (quantity > available) return res.status(400).json({ error: 'not enough tickets left', available });
  available -= quantity;
  reservations.push({ quantity, expiresAt: Date.now() + RESERVATION_TTL_MS });
  res.json({ status: 'reserved', quantity, available });
});

app.post('/api/waitlist/join', (req, res) => {
  const quantity = Number((req.body && req.body.quantity) || 0);
  if (!Number.isFinite(quantity) || quantity <= 0) return res.status(400).json({ error: 'invalid quantity' });
  const id = nextWaitlistId++;
  waitlist.push({ id, quantity, converted: false });
  res.json({ status: 'waitlisted', id, quantity });
});

// 🚨 VULNERABLE — converts without re-checking `available` at all.
app.post('/api/waitlist/:id/convert', (req, res) => {
  releaseExpired();
  const entry = waitlist.find((w) => w.id === Number(req.params.id));
  if (!entry) return res.status(404).json({ error: 'not found' });
  if (entry.converted) return res.status(400).json({ error: 'already converted' });
  entry.converted = true;
  available -= entry.quantity; // no check that `available >= entry.quantity`
  const result = { status: 'converted', quantity: entry.quantity, available };
  if (available < 0) result.flag = 'FLAG{inventory_exhaustion_hard_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[TicketBooking] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[TicketBooking] Visit http://localhost:' + PORT + ' to begin.\n');
});
