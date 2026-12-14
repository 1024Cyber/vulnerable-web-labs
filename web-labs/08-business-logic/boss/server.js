/**
 * web-labs :: 08-business-logic :: MegaStore (Boss App)
 *
 * MegaStore lets a customer check out, request a cash payout of their
 * store credit, and have that payout approved. Three business logic
 * flaws from this category chain together into a fraudulent cash-out:
 *
 *   Stage 1 (Price/Quantity Manipulation)  -> an unclamped store-credit
 *     field drives checkout negative, crediting the attacker's account
 *       -> Stage 2 (Workflow Bypass, trusted
 *                   webhook pattern)          -> a payout "confirmed by
 *          finance" flag is trusted directly from the client
 *            -> Stage 3 (Self-Approval Flaw)  -> the final approval step
 *               trusts a client-declared approver identity
 *
 * Build conventions: 🚨 marks each vulnerable spot. DO NOT deploy this
 * anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 16000;
const HOST = process.env.HOST || '0.0.0.0';

const catalog = { widget: 499.99 };
const users = [];
let nextUserId = 1;
const tokens = {};
const payouts = [];
let nextPayoutId = 1;

const app = express();
app.use(express.json());

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const t = header.startsWith('Bearer ') ? header.slice(7) : null;
  const userId = t && tokens[t];
  if (!userId) return res.status(401).json({ error: 'missing or invalid token' });
  req.userId = userId;
  req.user = users.find((u) => u.id === userId);
  next();
}

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>MegaStore</title>
  <style>body{font-family:'Segoe UI',system-ui,sans-serif;background:#141a1f;color:#dfe8ee;max-width:760px;margin:40px auto;padding:0 16px}
  .card{background:#1d262e;border:1px solid #2e3c47;border-radius:8px;padding:24px;margin-bottom:16px}</style>
  </head><body>
    <div class="card" style="text-align:center;padding:48px 24px">
      <h1>🛍️ MegaStore</h1>
      <p style="color:#8ea3ae">Checkout, store credit, and cash payouts.</p>
    </div>
    <div class="card">
      <h1>🔍 Hacker Note</h1>
      <p style="color:#8ea3ae;font-size:0.9em;margin:0">
        Three business logic flaws chain here: an unclamped store-credit
        field manufactures a large credit balance at checkout, a payout
        "confirmed by finance" flag is trusted directly from the client,
        and final approval trusts a client-declared approver identity.
        See README.md.
      </p>
    </div>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  const id = nextUserId++;
  users.push({ id, username, password, creditBalance: 0 });
  res.json({ status: 'registered', id });
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = users.find((u) => u.username === username && u.password === password);
  if (!user) return res.status(401).json({ error: 'invalid credentials' });
  const token = crypto.randomBytes(16).toString('hex');
  tokens[token] = user.id;
  res.json({ status: 'ok', token, userId: user.id });
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 1 — Price/Quantity Manipulation → manufacture a large store credit
// ═══════════════════════════════════════════════════════════════════════════

// 🚨 VULNERABLE — `storeCredit` subtracted with no cap against the
// order's own subtotal; a negative total becomes credit owed to the customer.
app.post('/api/checkout', auth, (req, res) => {
  const { item, quantity, storeCredit } = req.body || {};
  if (!catalog[item]) return res.status(400).json({ error: 'unknown item' });
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) return res.status(400).json({ error: 'invalid quantity' });
  const subtotal = catalog[item] * qty;
  const credit = Number(storeCredit) || 0;
  const total = subtotal - credit;
  if (total < 0) {
    req.user.creditBalance += -total;
  }
  res.json({ status: 'ok', subtotal, total, creditBalance: req.user.creditBalance });
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 2 — Workflow Bypass (trusted webhook pattern) → fake "finance
// confirmed" flag on a payout request
// ═══════════════════════════════════════════════════════════════════════════

app.post('/api/payout/request', auth, (req, res) => {
  const amount = Number((req.body && req.body.amount) || 0);
  if (amount <= 0 || amount > req.user.creditBalance) {
    return res.status(400).json({ error: 'amount exceeds available credit balance' });
  }
  const id = nextPayoutId++;
  payouts.push({ id, requesterId: req.userId, amount, financeConfirmed: false, approved: false });
  res.json({ status: 'requested', id });
});

// 🚨 VULNERABLE — meant to be called only by an internal finance
// system's webhook after real review; instead it trusts the caller.
app.post('/api/payout/:id/finance-confirm', auth, (req, res) => {
  const payout = payouts.find((p) => p.id === Number(req.params.id));
  if (!payout) return res.status(404).json({ error: 'not found' });
  if ((req.body && req.body.confirmed) === true) {
    payout.financeConfirmed = true;
  }
  res.json({ status: 'ok', payout });
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 3 — Self-Approval Flaw → trusted client-declared approver
// ═══════════════════════════════════════════════════════════════════════════

// 🚨 VULNERABLE — checks a CLIENT-SUPPLIED approverId, not the real session.
app.post('/api/payout/:id/approve', auth, (req, res) => {
  const payout = payouts.find((p) => p.id === Number(req.params.id));
  if (!payout) return res.status(404).json({ error: 'not found' });
  if (!payout.financeConfirmed) {
    return res.status(400).json({ error: 'payout has not been finance-confirmed' });
  }
  const claimedApproverId = Number((req.body && req.body.approverId) || req.userId);
  if (claimedApproverId === payout.requesterId) {
    return res.status(403).json({ error: 'cannot approve your own payout' });
  }
  payout.approved = true;
  payout.approvedBy = req.userId; // the REAL approver is still you
  const result = { status: 'approved', payout };
  if (payout.approved && payout.approvedBy === payout.requesterId) {
    result.flag = 'MSB{price_manipulation_workflow_bypass_self_approval_cashout_chain}';
  }
  res.json(result);
});

app.get('/api/chain-status', (req, res) => {
  res.json({
    stage1_hint: 'POST /api/checkout {item:"widget",quantity:1,storeCredit:<huge number>} manufactures a large creditBalance.',
    stage2_hint: 'POST /api/payout/request {amount} then POST /api/payout/<id>/finance-confirm {confirmed:true} — self-confirmed, no real finance check.',
    stage3_hint: 'POST /api/payout/<id>/approve {approverId:<any other number>} — approverId is self-declared, not derived from your real session.',
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[MegaStore] Boss app running at http://${HOST}:${PORT}`);
  console.log('[MegaStore] Visit http://localhost:' + PORT + ' to begin.\n');
});
