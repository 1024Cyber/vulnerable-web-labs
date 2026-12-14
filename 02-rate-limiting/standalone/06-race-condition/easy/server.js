/**
 * web-labs :: 02-rate-limiting :: 06-race-condition (easy)
 *
 * A coupon code is supposed to be single-use. The redemption logic
 * checks if it's been used, then marks it as used — two separate
 * steps with no atomic guarantee between them. Parallel requests
 * that both pass the "not yet used" check before either writes the
 * "used" flag can both redeem the same coupon.
 *
 * Grounded in: Dropbox "race condition when redeeming coupon codes"
 * HackerOne report; PortSwigger Web Security Academy Race Conditions lab.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10501;
const HOST = '0.0.0.0';

const coupons = {
  'SAVE50': { discount: 50, used: false, redemptions: 0 },
};
const userBalance = { attacker: 100 }; // start with $100 credit

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.post('/api/redeem', async (req, res) => {
  const { code = '', user = 'attacker' } = req.body;
  const coupon = coupons[code.toUpperCase()];

  if (!coupon) return res.status(404).json({ error: 'Coupon not found' });

  // 🚨 CHECK — then async gap — then ACT
  if (coupon.used) return res.status(400).json({ error: 'Coupon already used' });

  // Simulate async work (DB write, validation service call, etc.)
  await new Promise(r => setTimeout(r, 50));

  // By now, a parallel request may have already set coupon.used = true
  // but we already passed the check above
  coupon.used = true;
  coupon.redemptions++;
  userBalance[user] = (userBalance[user] || 0) + coupon.discount;

  res.json({
    success: true,
    discount: coupon.discount,
    balance: userBalance[user],
    total_redemptions: coupon.redemptions,
    flag: coupon.redemptions >= 2 ? 'FLAG{race_condition_easy_ok}' : null,
    note: coupon.redemptions >= 2 ? 'Coupon was redeemed multiple times via race condition!' : `Redeemed once. Race it for more.`,
  });
});

app.get('/api/status', (req, res) => {
  res.json({ balance: userBalance, coupons });
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Race Condition (easy) running at http://${HOST}:${PORT}`));
