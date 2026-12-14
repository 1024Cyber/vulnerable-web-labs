/**
 * web-labs :: 08-business-logic :: Password-Reset Logic Flaw — Hard
 *
 * Tokens are now genuinely single-use AND expire after 5 minutes —
 * both earlier tricks are closed on the token itself. The confirm
 * step was refactored at some point to check "is there a pending
 * reset for this username" instead of "does the token you presented
 * match the one we issued" — the token stopped being load-bearing.
 *
 * 🚨 VULNERABLE: POST /api/reset/confirm never actually verifies the
 * `token` field against anything — it just checks a per-username
 * pending-reset flag.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 16503;
const HOST = process.env.HOST || '0.0.0.0';

const MAX_AGE_MS = 5 * 60 * 1000;
const users = { victim: { password: crypto.randomBytes(12).toString('hex') } };
const tokens = {}; // token -> { username, issuedAt }
const pendingResets = {}; // username -> true, while a reset is outstanding

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🔁 AccountRecovery — Password Reset Flaw (Hard)</h1>
    <p>POST /api/reset/request {"username":"victim"}, POST /api/reset/confirm {"username":"victim","newPassword":"..."}</p>
  </body></html>`);
});

app.post('/api/reset/request', (req, res) => {
  const username = String((req.body && req.body.username) || '');
  if (!users[username]) return res.status(404).json({ error: 'unknown user' });
  const token = crypto.randomBytes(12).toString('hex');
  tokens[token] = { username, issuedAt: Date.now() };
  pendingResets[username] = true; // marks "a reset was requested for this user"
  res.json({ status: 'ok', message: 'a reset link was emailed (token not shown here anymore)' });
});

// 🚨 VULNERABLE — only checks `pendingResets[username]`; the `token`
// field is accepted in the request but never actually verified.
app.post('/api/reset/confirm', (req, res) => {
  const { username, newPassword } = req.body || {};
  if (!pendingResets[username]) {
    return res.status(400).json({ error: 'no pending reset for this user' });
  }
  users[username].password = String(newPassword || '');
  delete pendingResets[username];
  const result = { status: 'password reset', note: 'confirmed without ever presenting a valid token' };
  result.flag = 'FLAG{password_reset_flaw_hard_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[AccountRecovery] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[AccountRecovery] Visit http://localhost:' + PORT + ' to begin.\n');
});
