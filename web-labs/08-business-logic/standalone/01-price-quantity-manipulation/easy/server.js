/**
 * web-labs :: 08-business-logic :: Price/Quantity Manipulation — Easy
 *
 * ShopCart checks out an order using whatever price the CLIENT sends
 * for each item, instead of looking it up server-side from the
 * product catalog.
 *
 * 🚨 VULNERABLE: POST /api/checkout trusts `price` straight from the
 * request body.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16001;
const HOST = process.env.HOST || '0.0.0.0';

const catalog = { widget: 499.99 };
const orders = [];

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🛒 ShopCart — Price Manipulation (Easy)</h1>
    <p>POST /api/checkout {"item":"widget","quantity":1,"price":499.99}</p>
  </body></html>`);
});

// 🚨 VULNERABLE — uses the client-supplied price directly.
app.post('/api/checkout', (req, res) => {
  const { item, quantity, price } = req.body || {};
  if (!catalog[item]) return res.status(400).json({ error: 'unknown item' });
  const qty = Number(quantity);
  const unitPrice = Number(price);
  if (!Number.isFinite(qty) || qty <= 0) return res.status(400).json({ error: 'invalid quantity' });
  const total = unitPrice * qty;
  const order = { id: orders.length + 1, item, quantity: qty, unitPrice, total };
  orders.push(order);
  const result = { status: 'ok', order };
  if (total < 1.0) result.flag = 'FLAG{price_manipulation_easy_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ShopCart] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[ShopCart] Visit http://localhost:' + PORT + ' to begin.\n');
});
