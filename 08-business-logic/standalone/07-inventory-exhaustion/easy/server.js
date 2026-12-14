/**
 * web-labs :: 08-business-logic :: Inventory/Resource Exhaustion — Easy
 *
 * TicketBooking has exactly 50 tickets for an event. The reserve
 * endpoint never checks the requested quantity against what's
 * actually left.
 *
 * 🚨 VULNERABLE: reserve more tickets than exist in a single request.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16601;
const HOST = process.env.HOST || '0.0.0.0';

let available = 50;
const TOTAL = 50;

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🎫 TicketBooking — Inventory Exhaustion (Easy)</h1>
    <p>${TOTAL} tickets available. POST /api/reserve {"quantity":n}</p>
  </body></html>`);
});

app.get('/api/inventory', (req, res) => res.json({ available, total: TOTAL }));

// 🚨 VULNERABLE — no check that `quantity` fits within `available`.
app.post('/api/reserve', (req, res) => {
  const quantity = Number((req.body && req.body.quantity) || 0);
  if (!Number.isFinite(quantity) || quantity <= 0) return res.status(400).json({ error: 'invalid quantity' });
  available -= quantity;
  const result = { status: 'reserved', quantity, available };
  if (available < 0) result.flag = 'FLAG{inventory_exhaustion_easy_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[TicketBooking] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[TicketBooking] Visit http://localhost:' + PORT + ' to begin.\n');
});
