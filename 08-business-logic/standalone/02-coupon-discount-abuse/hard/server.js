/**
 * web-labs :: 08-business-logic :: Coupon/Discount Abuse — Hard
 *
 * Coupon codes are now matched case-insensitively and usage is
 * genuinely tracked — reusing the exact same cart no longer works.
 * The intended business rule is "one WELCOME10 per CUSTOMER." What's
 * actually implemented is "one WELCOME10 per CART" — and nothing
 * stops a customer from abandoning a cart and starting a new one.
 *
 * 🚨 VULNERABLE: `usedCodes` tracking lives on the cart object, which
 * POST /api/cart/new happily replaces with a fresh, empty one.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 16103;
const HOST = process.env.HOST || '0.0.0.0';

const ORDER_SUBTOTAL = 100.0;
const COUPON_CODE = 'WELCOME10';
const COUPON_PERCENT_OFF = 10;

const carts = {};
function newCart() {
  const id = crypto.randomBytes(6).toString('hex');
  carts[id] = { id, subtotal: ORDER_SUBTOTAL, total: ORDER_SUBTOTAL, usedCodes: [] };
  return carts[id];
}
let currentCartId = newCart().id;
let totalSuccessfulApplications = 0; // tracks real-world abuse: how many times WELCOME10 has actually been redeemed, across every cart

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🎟️ ShopCart — Coupon Abuse (Hard)</h1>
    <p>POST /api/cart/new — start a fresh cart. POST /api/apply-coupon {"code":"..."} applies to the current cart.</p>
  </body></html>`);
});

app.post('/api/cart/new', (req, res) => {
  const cart = newCart();
  currentCartId = cart.id;
  res.json({ status: 'ok', cart });
});

app.post('/api/apply-coupon', (req, res) => {
  const code = String((req.body && req.body.code) || '').toUpperCase();
  if (code !== COUPON_CODE) return res.status(400).json({ error: 'invalid coupon' });

  const cart = carts[currentCartId];
  // ✅ genuinely case-insensitive and genuinely checked against THIS cart
  if (cart.usedCodes.includes(code)) return res.status(400).json({ error: 'coupon already used' });
  cart.usedCodes.push(code);
  totalSuccessfulApplications++;

  cart.total = cart.total * (1 - COUPON_PERCENT_OFF / 100);
  // A coupon meant for "first order only" being successfully redeemed
  // more than once, across any carts, IS the exploit — one legitimate
  // use, anything beyond that proves the per-cart tracking was bypassed.
  const result = { status: 'applied', cart, totalSuccessfulApplications };
  if (totalSuccessfulApplications > 1) result.flag = 'FLAG{coupon_abuse_hard_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ShopCart] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[ShopCart] Visit http://localhost:' + PORT + ' to begin.\n');
});
