/**
 * web-labs :: 08-business-logic :: Price/Quantity Manipulation — Medium
 *
 * ShopCart now looks up the real price from the server-side catalog —
 * the client can no longer just declare a price. Quantity is still
 * taken from the client with no sign check at all.
 *
 * 🚨 VULNERABLE: a negative quantity makes `unitPrice * quantity`
 * negative — a "discount" with no floor.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16002;
const HOST = process.env.HOST || '0.0.0.0';

const catalog = { widget: 499.99 };
const orders = [];

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🛒 ShopCart — Price Manipulation (Medium)</h1>
    <p>POST /api/checkout {"item":"widget","quantity":1} — price comes from the catalog now.</p>
  </body></html>`);
});

// ✅ price is looked up server-side now
// 🚨 VULNERABLE — quantity is never checked to be positive.
app.post('/api/checkout', (req, res) => {
  const { item, quantity } = req.body || {};
  if (!catalog[item]) return res.status(400).json({ error: 'unknown item' });
  const qty = Number(quantity);
  if (!Number.isFinite(qty)) return res.status(400).json({ error: 'invalid quantity' });
  const unitPrice = catalog[item];
  const total = unitPrice * qty;
  const order = { id: orders.length + 1, item, quantity: qty, unitPrice, total };
  orders.push(order);
  const result = { status: 'ok', order };
  if (total < 0) result.flag = 'FLAG{price_manipulation_medium_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ShopCart] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[ShopCart] Visit http://localhost:' + PORT + ' to begin.\n');
});
