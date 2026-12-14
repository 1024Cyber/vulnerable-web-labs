/**
 * web-labs :: 01-auth :: 07-password-reset (hard)
 *
 * The team fixed the medium tier's bug the way most real teams do:
 * they added an allowlist check on the Host header. Sending a
 * malicious Host now gets flatly rejected — genuinely fixed for that
 * exact header.
 *
 * The remaining bug: this app sits (or is meant to sit) behind a
 * reverse proxy, so somewhere along the way someone also added support
 * for X-Forwarded-Host — a header proxies use to tell the app what the
 * original external hostname was. The link-building code prefers
 * X-Forwarded-Host when present, and nobody applied the same allowlist
 * check to it. Since X-Forwarded-Host is just as attacker-controllable
 * as Host when there's no actual trusted proxy stripping it, this
 * reopens the exact same poisoning bug through a different door.
 *
 * This exact bypass pattern (Host is validated, X-Forwarded-Host is
 * not) shows up repeatedly in real Host Header Injection writeups as
 * the natural next thing to try once the obvious header is locked down.
 */

const express = require('express');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8603;
const HOST = process.env.HOST || '0.0.0.0';

const ALLOWED_HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];

const users = {
  admin: { password: 'Sup3r-Original-Pass!' },
  jdoe:  { password: 'letmein' },
};

const resetTokens = {};

function resolveHost(req) {
  // ✅ Host itself is checked against an allowlist...
  const rawHost = req.headers.host;
  if (!ALLOWED_HOSTS.includes(rawHost)) {
    return null; // reject outright
  }
  // 🚨 ...but X-Forwarded-Host, if present, silently overrides it,
  // with no allowlist check applied to it at all.
  const forwardedHost = req.headers['x-forwarded-host'];
  return forwardedHost || rawHost;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/forgot-password', (req, res) => res.sendFile(path.join(__dirname, 'public', 'forgot-password.html')));
app.get('/reset-password', (req, res) => res.sendFile(path.join(__dirname, 'public', 'reset-password.html')));

app.post('/forgot-password', (req, res) => {
  const { username } = req.body || {};

  const effectiveHost = resolveHost(req);
  if (!effectiveHost) {
    return res.status(400).send('Invalid request.');
  }

  if (!users[username]) {
    return res.send('If that account exists, a reset link has been sent.');
  }

  const token = crypto.randomBytes(32).toString('hex');
  resetTokens[token] = username;

  console.log(`[EMAIL to ${username}] Reset your password: http://${effectiveHost}/reset-password?token=${token}`);
  res.send('If that account exists, a reset link has been sent.');
});

app.post('/reset-password', (req, res) => {
  const { token, newPassword } = req.body || {};
  const username = resetTokens[token];
  if (!username) return res.status(401).send('Invalid or expired token.');

  delete resetTokens[token];
  users[username].password = newPassword;

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Password Reset</h1>
      ${username === 'admin'
        ? `<p style="color: green;"><b>FLAG{password_reset_hard_ok}</b><br>You bypassed the Host allowlist using X-Forwarded-Host instead.</p>`
        : `<p>Password updated for ${username}.</p>`
      }
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Password Reset Poisoning via X-Forwarded-Host (hard) running at http://${HOST}:${PORT}`));
