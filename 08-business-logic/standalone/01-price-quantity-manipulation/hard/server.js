/**
 * web-labs :: 08-business-logic :: Price/Quantity Manipulation — Hard
 *
 * Quantity is now genuinely validated to be a positive number — the
 * medium tier's trick is closed. A newer "apply store credit" feature
 * subtracts a client-supplied amount from the total with no ceiling
 * check against the order's actual value.
 *
 * 🚨 VULNERABLE: `storeCredit` can exceed the order total, driving the
 * final charge negative.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16003;
const HOST = process.env.HOST || '0.0.0.0';

const catalog = { widget: 499.99 };
const orders = [];

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🛒 ShopCart — Price Manipulation (Hard)</h1>
    <p>POST /api/checkout {"item":"widget","quantity":1,"storeCredit":0}</p>
  </body></html>`);
});

app.post('/api/checkout', (req, res) => {
  const { item, quantity, storeCredit } = req.body || {};
  if (!catalog[item]) return res.status(400).json({ error: 'unknown item' });
  const qty = Number(quantity);
  // ✅ genuinely validated — no negative-quantity trick anymore.
  if (!Number.isFinite(qty) || qty <= 0) return res.status(400).json({ error: 'invalid quantity' });

  const unitPrice = catalog[item];
  const subtotal = unitPrice * qty;

  // 🚨 VULNERABLE — storeCredit subtracted with no cap at the order's
  // own subtotal.
  const credit = Number(storeCredit) || 0;
  const total = subtotal - credit;

  const order = { id: orders.length + 1, item, quantity: qty, unitPrice, subtotal, storeCredit: credit, total };
  orders.push(order);
  const result = { status: 'ok', order };
  if (total < 0) result.flag = 'FLAG{price_manipulation_hard_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ShopCart] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[ShopCart] Visit http://localhost:' + PORT + ' to begin.\n');
});
