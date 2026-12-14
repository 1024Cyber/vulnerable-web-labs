/**
 * web-labs :: 08-business-logic :: Password-Reset Logic Flaw — Medium
 *
 * AccountRecovery now deletes a reset token the moment it's used — no
 * more replaying the same token. Nothing checks how OLD a token is
 * before accepting it, though: a token issued seconds, hours, or
 * months ago is treated identically.
 *
 * 🚨 VULNERABLE: there is no expiration check anywhere in the confirm
 * flow — only single-use consumption, never time-based invalidation.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 16502;
const HOST = process.env.HOST || '0.0.0.0';

const users = { victim: { password: crypto.randomBytes(12).toString('hex') } };
const tokens = {}; // token -> { username, issuedAt }

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🔁 AccountRecovery — Password Reset Flaw (Medium)</h1>
    <p>POST /api/reset/request {"username":"victim"} → token. Wait a bit, then confirm — still works.</p>
  </body></html>`);
});

app.post('/api/reset/request', (req, res) => {
  const username = String((req.body && req.body.username) || '');
  if (!users[username]) return res.status(404).json({ error: 'unknown user' });
  const token = crypto.randomBytes(12).toString('hex');
  tokens[token] = { username, issuedAt: Date.now() };
  res.json({ status: 'ok', token });
});

// ✅ single-use is genuinely enforced — the token is deleted on use.
// 🚨 VULNERABLE — no check on `issuedAt` at all; age never matters.
app.post('/api/reset/confirm', (req, res) => {
  const { token, newPassword } = req.body || {};
  const entry = tokens[token];
  if (!entry) return res.status(400).json({ error: 'invalid or already-used token' });
  const ageMs = Date.now() - entry.issuedAt;
  users[entry.username].password = String(newPassword || '');
  delete tokens[token]; // single-use IS enforced
  const result = { status: 'password reset', tokenAgeMs: ageMs };
  if (ageMs > 1000) result.flag = 'FLAG{password_reset_flaw_medium_ok}'; // proves no max-age was ever enforced
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[AccountRecovery] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[AccountRecovery] Visit http://localhost:' + PORT + ' to begin.\n');
});
