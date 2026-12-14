/**
 * web-labs :: 01-auth :: 07-password-reset (easy)
 *
 * Password reset tokens are generated as md5(username) — no random
 * component, no server-side secret mixed in. Anyone who knows (or
 * guesses) a username can compute their own valid reset token for
 * that account entirely offline, without ever triggering an email or
 * seeing anything the server sends.
 */

const express = require('express');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8601;
const HOST = process.env.HOST || '0.0.0.0';

const users = {
  admin: { password: 'Sup3r-Original-Pass!' },
  jdoe:  { password: 'letmein' },
};

function generateToken(username) {
  // 🚨 Fully predictable — no secret, no randomness
  return crypto.createHash('md5').update(username).digest('hex');
}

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
  const token = generateToken(username);
  console.log(`[EMAIL to ${username}] Reset your password: http://localhost:${PORT}/reset-password?username=${username}&token=${token}`);
  res.send('If that account exists, a reset link has been sent.');
});

app.post('/reset-password', (req, res) => {
  const { username, token, newPassword } = req.body || {};
  if (!users[username]) return res.status(400).send('Unknown user.');

  const expected = generateToken(username);
  if (token !== expected) return res.status(401).send('Invalid or expired token.');

  users[username].password = newPassword;
  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Password Reset</h1>
      ${username === 'admin'
        ? `<p style="color: green;"><b>FLAG{password_reset_easy_ok}</b><br>You computed admin's reset token offline without ever seeing the actual reset email.</p>`
        : `<p>Password updated for ${username}. (Try the same trick against "admin" for the flag.)</p>`
      }
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Password Reset - Predictable Token (easy) running at http://${HOST}:${PORT}`));
