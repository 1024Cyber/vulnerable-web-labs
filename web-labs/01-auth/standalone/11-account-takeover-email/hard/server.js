/**
 * web-labs :: 01-auth :: 11-account-takeover-email (hard)
 *
 * Both earlier bugs are fixed: signup now requires clicking a
 * verification link before the account is usable, and "Sign in with
 * Google" refuses to auto-link to an existing unverified account —
 * it creates a separate pending record instead and requires manual
 * confirmation.
 *
 * The remaining bug is CSRF on the account-settings email-change
 * endpoint: it's a plain POST that only checks the session cookie,
 * with no CSRF token and no re-authentication (no current-password
 * confirmation) required to change something as sensitive as the
 * account's registered email. Since browsers attach cookies
 * automatically to cross-site requests, a malicious page can silently
 * submit this form using the victim's own session the moment they
 * visit it. Once the email is changed to one the attacker controls,
 * "Forgot password" hands over full control of the account.
 *
 * This mirrors real, highly-rated disclosed reports (CSRF on
 * security-question/email-change flows leading to full account
 * takeover appears repeatedly in HackerOne's top reports of all time).
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 9003;
const HOST = process.env.HOST || '0.0.0.0';

const accounts = {
  'victim@company.com': { password: 'Victims-Real-Password-123' },
};
const resetTokens = {}; // token -> email
const sessions = {};

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// For lab purposes: visiting this endpoint simulates "the victim is
// already logged in" (as a real app's normal session would be) —
// avoids needing a full separate login UI just to set the scene.
app.get('/simulate-victim-session', (req, res) => {
  const sid = crypto.randomBytes(8).toString('hex');
  sessions[sid] = 'victim@company.com';
  res.cookie('sessionId', sid, { httpOnly: false });
  res.send('Victim session established. <a href="/account">Go to account settings</a>');
});

app.get('/account', (req, res) => res.sendFile(path.join(__dirname, 'public', 'account.html')));

app.get('/whoami-email', (req, res) => {
  const sid = req.cookies.sessionId;
  const email = sid && sessions[sid];
  if (!email) return res.status(401).json({ error: 'not logged in' });
  res.json({ email });
});

// 🚨 VULNERABLE — no CSRF token, no current-password confirmation.
// Only the (auto-attached, cross-site-visible) session cookie gates this.
app.post('/account/change-email', (req, res) => {
  const sid = req.cookies.sessionId;
  const currentEmail = sid && sessions[sid];
  if (!currentEmail) return res.status(401).send('Not logged in.');

  const { newEmail } = req.body || {};
  if (!newEmail) return res.status(400).send('newEmail required.');

  const account = accounts[currentEmail];
  delete accounts[currentEmail];
  accounts[newEmail] = account;
  sessions[sid] = newEmail;

  res.send(`Email changed to ${newEmail}.`);
});

app.get('/forgot-password', (req, res) => res.sendFile(path.join(__dirname, 'public', 'forgot-password.html')));

app.post('/forgot-password', (req, res) => {
  const { email } = req.body || {};
  if (!accounts[email]) return res.send('If that account exists, a reset link has been sent.');

  const token = crypto.randomBytes(8).toString('hex');
  resetTokens[token] = email;
  console.log(`[EMAIL to ${email}] Reset your password: http://localhost:${PORT}/reset-password?token=${token}`);
  res.send('If that account exists, a reset link has been sent.');
});

app.post('/reset-password', (req, res) => {
  const { token, newPassword } = req.body || {};
  const email = resetTokens[token];
  if (!email) return res.status(401).send('Invalid or expired token.');
  delete resetTokens[token];
  accounts[email].password = newPassword;

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Password Reset</h1>
      ${email === 'attacker@evil.com'
        ? `<p style="color: green;"><b>FLAG{csrf_email_change_hard_ok}</b><br>You CSRF'd the email change, then used forgot-password on the account's NEW (attacker-controlled) email to fully take it over.</p>`
        : `<p>Password updated for ${email}.</p>`
      }
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Account Takeover - CSRF Email Change (hard) running at http://${HOST}:${PORT}`));
