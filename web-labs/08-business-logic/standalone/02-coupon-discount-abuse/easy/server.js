/**
 * web-labs :: 08-business-logic :: Coupon/Discount Abuse — Easy
 *
 * ShopCart has a one-time "WELCOME10" discount code — 10% off, meant
 * for a customer's first order only. Nothing tracks whether it's
 * already been used.
 *
 * 🚨 VULNERABLE: POST /api/apply-coupon can be called an unlimited
 * number of times, stacking the discount every time.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16101;
const HOST = process.env.HOST || '0.0.0.0';

const ORDER_SUBTOTAL = 100.0;
const COUPON_CODE = 'WELCOME10';
const COUPON_PERCENT_OFF = 10;

let cart = { subtotal: ORDER_SUBTOTAL, total: ORDER_SUBTOTAL };

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🎟️ ShopCart — Coupon Abuse (Easy)</h1>
    <p>Cart subtotal: $${ORDER_SUBTOTAL.toFixed(2)}. POST /api/apply-coupon {"code":"WELCOME10"}</p>
  </body></html>`);
});

// 🚨 VULNERABLE — no tracking of whether this coupon was already used.
app.post('/api/apply-coupon', (req, res) => {
  const code = String((req.body && req.body.code) || '');
  if (code !== COUPON_CODE) return res.status(400).json({ error: 'invalid coupon' });
  cart.total = cart.total * (1 - COUPON_PERCENT_OFF / 100);
  const result = { status: 'applied', cart };
  if (cart.total < 20) result.flag = 'FLAG{coupon_abuse_easy_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ShopCart] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[ShopCart] Visit http://localhost:' + PORT + ' to begin.\n');
});
