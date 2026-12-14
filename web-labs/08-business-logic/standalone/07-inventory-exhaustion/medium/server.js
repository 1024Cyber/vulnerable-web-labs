/**
 * web-labs :: 08-business-logic :: Inventory/Resource Exhaustion — Medium
 *
 * TicketBooking now caps each reservation request at 4 tickets and
 * genuinely checks it against what's left. Nothing about a
 * reservation ever expires, though, and nothing requires it to turn
 * into an actual paid order — so the "4 per request" limit does
 * nothing to stop someone from just calling reserve over and over.
 *
 * 🚨 VULNERABLE: repeated (individually valid) reservation calls can
 * hoard the entire inventory with no purchase ever completed.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16602;
const HOST = process.env.HOST || '0.0.0.0';

let available = 20; // smaller pool so hoarding it is quick to demonstrate
const TOTAL = 20;
const MAX_PER_REQUEST = 4;
let reservationCount = 0;

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🎫 TicketBooking — Inventory Exhaustion (Medium)</h1>
    <p>${TOTAL} tickets available, max ${MAX_PER_REQUEST} per request. POST /api/reserve {"quantity":n} — reservations never expire.</p>
  </body></html>`);
});

app.get('/api/inventory', (req, res) => res.json({ available, total: TOTAL }));

// ✅ per-request quantity genuinely capped and checked against inventory.
// 🚨 VULNERABLE — the reservation itself never expires or requires checkout.
app.post('/api/reserve', (req, res) => {
  const quantity = Number((req.body && req.body.quantity) || 0);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > MAX_PER_REQUEST) {
    return res.status(400).json({ error: `quantity must be between 1 and ${MAX_PER_REQUEST}` });
  }
  if (quantity > available) {
    return res.status(400).json({ error: 'not enough tickets left', available });
  }
  available -= quantity;
  reservationCount++;
  const result = { status: 'reserved', quantity, available, reservationCount };
  if (available <= 0) result.flag = 'FLAG{inventory_exhaustion_medium_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[TicketBooking] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[TicketBooking] Visit http://localhost:' + PORT + ' to begin.\n');
});
