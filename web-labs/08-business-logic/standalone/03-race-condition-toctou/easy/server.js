/**
 * web-labs :: 08-business-logic :: Race Condition (TOCTOU) — Easy
 *
 * GiftCardRedeem checks a card's balance, then (after a brief delay —
 * standing in for a realistic async operation like a database write)
 * deducts the redeemed amount. Nothing stops two requests for the SAME
 * card from both passing the balance check before either deduction
 * lands.
 *
 * 🚨 VULNERABLE: classic Time-Of-Check to Time-Of-Use — no locking
 * between checking the balance and writing the new one.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16201;
const HOST = process.env.HOST || '0.0.0.0';

const cards = { GIFT100: { balance: 100 } };
let totalRedeemed = 0;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🎁 GiftCardRedeem — Race Condition (Easy)</h1>
    <p>POST /api/redeem {"code":"GIFT100","amount":100} — try firing several concurrently.</p>
  </body></html>`);
});

// 🚨 VULNERABLE — check, then (after an async gap) deduct. No lock.
app.post('/api/redeem', async (req, res) => {
  const code = String((req.body && req.body.code) || '');
  const amount = Number((req.body && req.body.amount) || 0);
  const card = cards[code];
  if (!card) return res.status(404).json({ error: 'unknown card' });
  if (amount <= 0) return res.status(400).json({ error: 'invalid amount' });

  if (card.balance < amount) {
    return res.status(400).json({ error: 'insufficient balance', balance: card.balance });
  }
  await delay(50); // simulates a realistic async operation (DB write, payment call, ...)
  card.balance -= amount;
  totalRedeemed += amount;

  const result = { status: 'redeemed', amount, remainingBalance: card.balance, totalRedeemedEver: totalRedeemed };
  if (totalRedeemed > 100) result.flag = 'FLAG{race_condition_easy_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[GiftCardRedeem] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[GiftCardRedeem] Visit http://localhost:' + PORT + ' to begin.\n');
});
