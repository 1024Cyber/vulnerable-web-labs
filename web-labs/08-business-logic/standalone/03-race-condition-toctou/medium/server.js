/**
 * web-labs :: 08-business-logic :: Race Condition (TOCTOU) — Medium
 *
 * GiftCardRedeem now holds an in-memory lock per card code while a
 * redemption is in flight — concurrent requests for the exact same
 * code genuinely queue up now. The lock is keyed by the RAW submitted
 * code; the card lookup underneath it normalizes (trims + uppercases)
 * first.
 *
 * 🚨 VULNERABLE: "GIFT100", "gift100", and " GIFT100 " all resolve to
 * the same real card, but each locks a DIFFERENT key — concurrent
 * requests using different casing/whitespace never block each other.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16202;
const HOST = process.env.HOST || '0.0.0.0';

const cards = { GIFT100: { balance: 100 } };
let totalRedeemed = 0;
const locks = new Set();

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function normalize(code) {
  return String(code).trim().toUpperCase();
}

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🎁 GiftCardRedeem — Race Condition (Medium)</h1>
    <p>POST /api/redeem {"code":"GIFT100","amount":100} — locked per exact code string now.</p>
  </body></html>`);
});

app.post('/api/redeem', async (req, res) => {
  const rawCode = String((req.body && req.body.code) || '');
  const amount = Number((req.body && req.body.amount) || 0);

  // 🚨 VULNERABLE — locks the RAW code, not the normalized one.
  if (locks.has(rawCode)) return res.status(409).json({ error: 'redemption already in progress for this code' });
  locks.add(rawCode);

  try {
    const normalized = normalize(rawCode);
    const card = cards[normalized];
    if (!card) return res.status(404).json({ error: 'unknown card' });
    if (amount <= 0) return res.status(400).json({ error: 'invalid amount' });
    if (card.balance < amount) return res.status(400).json({ error: 'insufficient balance', balance: card.balance });

    await delay(50);
    card.balance -= amount;
    totalRedeemed += amount;

    const result = { status: 'redeemed', amount, remainingBalance: card.balance, totalRedeemedEver: totalRedeemed };
    if (totalRedeemed > 100) result.flag = 'FLAG{race_condition_medium_ok}';
    res.json(result);
  } finally {
    locks.delete(rawCode);
  }
});

app.listen(PORT, HOST, () => {
  console.log(`\n[GiftCardRedeem] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[GiftCardRedeem] Visit http://localhost:' + PORT + ' to begin.\n');
});
