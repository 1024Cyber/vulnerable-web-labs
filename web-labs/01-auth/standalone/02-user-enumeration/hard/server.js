/**
 * web-labs :: 01-auth :: 02-user-enumeration (hard)
 *
 * /login is now properly fixed: identical message AND equalized timing
 * (a dummy hash comparison runs even for unknown usernames, so there's
 * no measurable gap). Enumeration is no longer possible there.
 *
 * But there's a separate "forgot password" flow. It also returns an
 * identical message and status code for valid vs. invalid emails —
 * looks correctly fixed at a glance. The catch: the HTML response body
 * is a few bytes longer for valid accounts (a hidden tracking element
 * only rendered when an account was actually found), which shows up as
 * a Content-Length difference. Real apps leak this kind of thing all
 * the time via response size, not just visible text.
 */

const express = require('express');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8103;
const HOST = process.env.HOST || '0.0.0.0';

const USERS = {
  admin:  { password: 'W1nter-Is-Coming!', email: 'admin@corp.local' },
  jsmith: { password: 'summer2023',        email: 'jsmith@corp.local' },
  mklein: { password: 'ilovecats99',       email: 'mklein@corp.local' },
};

const DUMMY_HASH = crypto.pbkdf2Sync('dummy-password', 'lab-salt', 150000, 32, 'sha256').toString('hex');

function expensiveHashCompare(password, expected) {
  const derived = crypto.pbkdf2Sync(password, 'lab-salt', 150000, 32, 'sha256').toString('hex');
  const expectedDerived = crypto.pbkdf2Sync(expected, 'lab-salt', 150000, 32, 'sha256').toString('hex');
  return derived === expectedDerived;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));
app.get('/forgot-password', (req, res) => res.sendFile(path.join(__dirname, 'public', 'forgot-password.html')));

// ✅ FIXED — identical message, equalized timing (dummy hash always runs)
app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).send('Missing username or password.');
  }

  const user = USERS[username];
  const ok = user
    ? expensiveHashCompare(password, user.password)
    : (expensiveHashCompare(password, DUMMY_HASH), false); // same cost either way

  if (!ok) {
    return res.status(401).send('Invalid username or password. <a href="/login">Try again</a>');
  }

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Welcome, ${username}</h1>
      <p>Logged in normally. The bug in this lab isn't here — check the "Forgot password" flow.</p>
    </body></html>
  `);
});

// 🚨 VULNERABLE — identical text/status, but response length differs
app.post('/forgot-password', (req, res) => {
  const { email } = req.body || {};
  if (typeof email !== 'string') {
    return res.status(400).send('Missing email.');
  }

  const found = Object.values(USERS).some(u => u.email === email);

  const trackingPixel = found ? '<div style="display:none" id="rt">1</div>' : '';

  res.status(200).send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Password Reset</h1>
      <p>If an account with that email exists, we've sent a password reset link.</p>
      ${trackingPixel}
      <a href="/login">Back to login</a>
    </body></html>
  `);
});

// Flag endpoint — reachable once you've confirmed a valid admin email via
// the forgot-password length side-channel and submit it here to prove it.
app.post('/confirm-email', (req, res) => {
  const { email } = req.body || {};
  if (email === USERS.admin.email) {
    return res.send(`<h1 style="color:green;">FLAG{user_enum_hard_ok}</h1><p>Confirmed ${email} exists via the response-length side channel.</p>`);
  }
  res.status(400).send('That does not look like the confirmed admin email yet.');
});

app.listen(PORT, HOST, () => console.log(`[web-labs] User Enumeration (hard) running at http://${HOST}:${PORT}`));
