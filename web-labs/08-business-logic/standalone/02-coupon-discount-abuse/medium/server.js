/**
 * web-labs :: 08-business-logic :: Coupon/Discount Abuse — Medium
 *
 * ShopCart now tracks which coupon codes have already been used. The
 * tracking set stores the code exactly as submitted — case-sensitive —
 * even though coupon codes are conventionally treated as
 * case-insensitive everywhere else in the business.
 *
 * 🚨 VULNERABLE: "WELCOME10" and "welcome10" are tracked as two
 * different codes, even though both apply the same discount.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16102;
const HOST = process.env.HOST || '0.0.0.0';

const ORDER_SUBTOTAL = 100.0;
const COUPON_CODE = 'WELCOME10';
const COUPON_PERCENT_OFF = 10;

let cart = { subtotal: ORDER_SUBTOTAL, total: ORDER_SUBTOTAL };
const usedCodes = new Set(); // 🚨 case-sensitive

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🎟️ ShopCart — Coupon Abuse (Medium)</h1>
    <p>Cart subtotal: $${ORDER_SUBTOTAL.toFixed(2)}. Coupon codes are matched case-insensitively... supposedly.</p>
  </body></html>`);
});

app.post('/api/apply-coupon', (req, res) => {
  const code = String((req.body && req.body.code) || '');
  if (code.toUpperCase() !== COUPON_CODE) return res.status(400).json({ error: 'invalid coupon' });

  // 🚨 VULNERABLE — tracks the raw submitted code, not a normalized form.
  if (usedCodes.has(code)) return res.status(400).json({ error: 'coupon already used' });
  usedCodes.add(code);

  cart.total = cart.total * (1 - COUPON_PERCENT_OFF / 100);
  const result = { status: 'applied', cart };
  if (cart.total < 50) result.flag = 'FLAG{coupon_abuse_medium_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ShopCart] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[ShopCart] Visit http://localhost:' + PORT + ' to begin.\n');
});
