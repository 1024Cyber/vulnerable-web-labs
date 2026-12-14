/**
 * web-labs :: 01-auth :: 07-password-reset (medium)
 *
 * The token itself is fixed here — cryptographically random, 32 bytes,
 * genuinely unguessable, and bound to the specific username. Good.
 *
 * The remaining bug: the reset email's link is built using the raw
 * `Host` header from the incoming request, with no validation against
 * an allowlist. An attacker can request a reset FOR THE VICTIM's
 * username while supplying their own domain as the Host header — the
 * "email" (logged to console here, standing in for a real inbox) will
 * contain a link pointing at the attacker's domain, with the real
 * valid token attached. If the victim clicks it, the token leaks to
 * the attacker's server logs. The attacker then uses that token
 * directly against the real site to take over the account.
 *
 * This matches numerous real disclosed/paid reports ($800-$1000+
 * bounties, a Feb 2024 CVE in MantisBT) almost exactly.
 */

const express = require('express');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8602;
const HOST = process.env.HOST || '0.0.0.0';

const users = {
  admin: { password: 'Sup3r-Original-Pass!' },
  jdoe:  { password: 'letmein' },
};

const resetTokens = {}; // token -> username

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/forgot-password', (req, res) => res.sendFile(path.join(__dirname, 'public', 'forgot-password.html')));
app.get('/reset-password', (req, res) => res.sendFile(path.join(__dirname, 'public', 'reset-password.html')));

app.post('/forgot-password', (req, res) => {
  const { username } = req.body || {};
  if (!users[username]) {
    return res.send('If that account exists, a reset link has been sent.');
  }

  const token = crypto.randomBytes(32).toString('hex'); // ✅ genuinely random now
  resetTokens[token] = username;

  // 🚨 Host comes straight from the client-controlled request header
  const host = req.headers.host;
  console.log(`[EMAIL to ${username}] Reset your password: http://${host}/reset-password?token=${token}`);

  res.send('If that account exists, a reset link has been sent.');
});

app.post('/reset-password', (req, res) => {
  const { token, newPassword } = req.body || {};
  const username = resetTokens[token];
  if (!username) return res.status(401).send('Invalid or expired token.');

  delete resetTokens[token]; // single-use, that part is fine here
  users[username].password = newPassword;

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Password Reset</h1>
      ${username === 'admin'
        ? `<p style="color: green;"><b>FLAG{password_reset_medium_ok}</b><br>You poisoned the reset link's domain and captured admin's real token.</p>`
        : `<p>Password updated for ${username}.</p>`
      }
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Password Reset Poisoning (medium) running at http://${HOST}:${PORT}`));
