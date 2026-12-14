/**
 * web-labs :: 08-business-logic :: Password-Reset Logic Flaw — Easy
 *
 * AccountRecovery issues a reset token and lets it be used to set a
 * new password. The token is never invalidated after a successful
 * reset.
 *
 * 🚨 VULNERABLE: the exact same token can be replayed to reset the
 * password again, and again, indefinitely.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 16501;
const HOST = process.env.HOST || '0.0.0.0';

const users = { victim: { password: crypto.randomBytes(12).toString('hex') } };
const tokens = {}; // token -> username

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🔁 AccountRecovery — Password Reset Flaw (Easy)</h1>
    <p>POST /api/reset/request {"username":"victim"} → token (normally emailed).</p>
    <p>POST /api/reset/confirm {"token":"...","newPassword":"..."}</p>
  </body></html>`);
});

app.post('/api/reset/request', (req, res) => {
  const username = String((req.body && req.body.username) || '');
  if (!users[username]) return res.status(404).json({ error: 'unknown user' });
  const token = crypto.randomBytes(12).toString('hex');
  tokens[token] = username;
  // Normally emailed privately; returned here directly so the lab is
  // fully curl-testable without a real mail server.
  res.json({ status: 'ok', token });
});

// 🚨 VULNERABLE — the token is never removed/invalidated after use.
app.post('/api/reset/confirm', (req, res) => {
  const { token, newPassword } = req.body || {};
  const username = tokens[token];
  if (!username) return res.status(400).json({ error: 'invalid or expired token' });
  users[username].password = String(newPassword || '');
  res.json({ status: 'password reset' });
});

app.post('/api/login-check', (req, res) => {
  const { username, password } = req.body || {};
  if (users[username] && users[username].password === password) {
    return res.json({ ok: true });
  }
  res.json({ ok: false });
});

app.get('/api/win-check', (req, res) => {
  const { token } = req.query;
  if (tokens[token]) {
    return res.json({ flag: 'FLAG{password_reset_flaw_easy_ok}', note: 'token still valid after a prior use' });
  }
  res.json({ flag: null, note: 'token no longer valid — reset it, use it once, then check again' });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[AccountRecovery] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[AccountRecovery] Visit http://localhost:' + PORT + ' to begin.\n');
});
