/**
 * web-labs :: 08-business-logic :: Race Condition (TOCTOU) — Hard
 *
 * /api/redeem now locks on the NORMALIZED card code — genuinely
 * race-free, whatever casing or whitespace you throw at it. A newer
 * "transfer balance between two cards" endpoint, added for a gifting
 * feature, does its own check-then-deduct with no locking of either
 * card at all.
 *
 * 🚨 VULNERABLE: POST /api/transfer never acquired a lock — the exact
 * same race from the easy tier, reintroduced in a different code path.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16203;
const HOST = process.env.HOST || '0.0.0.0';

const cards = {
  GIFT100: { balance: 100 },
  EMPTY: { balance: 0 },
};
let totalOverdrawn = 0;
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
    <h1>🎁 GiftCardRedeem — Race Condition (Hard)</h1>
    <p>POST /api/redeem (locked, normalized) and POST /api/transfer {"fromCode":"GIFT100","toCode":"EMPTY","amount":100} (not locked at all).</p>
  </body></html>`);
});

// ✅ FIXED — locks the normalized key.
app.post('/api/redeem', async (req, res) => {
  const normalized = normalize((req.body && req.body.code) || '');
  const amount = Number((req.body && req.body.amount) || 0);

  if (locks.has(normalized)) return res.status(409).json({ error: 'redemption already in progress for this code' });
  locks.add(normalized);
  try {
    const card = cards[normalized];
    if (!card) return res.status(404).json({ error: 'unknown card' });
    if (amount <= 0) return res.status(400).json({ error: 'invalid amount' });
    if (card.balance < amount) return res.status(400).json({ error: 'insufficient balance', balance: card.balance });
    await delay(50);
    card.balance -= amount;
    res.json({ status: 'redeemed', amount, remainingBalance: card.balance });
  } finally {
    locks.delete(normalized);
  }
});

// 🚨 VULNERABLE — no locking on either card at all.
app.post('/api/transfer', async (req, res) => {
  const fromCode = normalize((req.body && req.body.fromCode) || '');
  const toCode = normalize((req.body && req.body.toCode) || '');
  const amount = Number((req.body && req.body.amount) || 0);
  const fromCard = cards[fromCode];
  const toCard = cards[toCode];
  if (!fromCard || !toCard) return res.status(404).json({ error: 'unknown card' });
  if (amount <= 0) return res.status(400).json({ error: 'invalid amount' });

  if (fromCard.balance < amount) {
    return res.status(400).json({ error: 'insufficient balance', balance: fromCard.balance });
  }
  await delay(50);
  fromCard.balance -= amount;
  toCard.balance += amount;

  if (fromCard.balance < 0) totalOverdrawn += Math.abs(fromCard.balance);

  const result = { status: 'transferred', amount, fromBalance: fromCard.balance, toBalance: toCard.balance };
  if (totalOverdrawn > 0) result.flag = 'FLAG{race_condition_hard_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[GiftCardRedeem] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[GiftCardRedeem] Visit http://localhost:' + PORT + ' to begin.\n');
});
