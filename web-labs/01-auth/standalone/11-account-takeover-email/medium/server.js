/**
 * web-labs :: 01-auth :: 11-account-takeover-email (medium)
 *
 * The easy tier's bug is fixed — /complete-login now derives identity
 * from the access token's real, server-recorded owner, never from a
 * client-supplied field.
 *
 * The remaining bug is a "preemptive account takeover": plain
 * email/password signup never verifies that you actually own the
 * email address you registered with. An attacker can sign up using a
 * VICTIM's email (one the victim hasn't used on this site yet) with a
 * password only the attacker knows. Later, when the real victim shows
 * up and clicks "Sign in with Google" using that same email, the app
 * finds the existing (attacker-created) account and silently logs
 * them into it — no warning, no ownership check, no requirement that
 * the two are the same person. The attacker's original password still
 * works on that account forever after, alongside the victim's Google
 * login. This is a well-documented real OAuth-integration pitfall.
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 9002;
const HOST = process.env.HOST || '0.0.0.0';

const accounts = {}; // email -> { password, note }
const sessions = {};

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

function ensureSession(req, res) {
  let sid = req.cookies.sessionId;
  if (!sid) {
    sid = crypto.randomBytes(8).toString('hex');
    res.cookie('sessionId', sid, { httpOnly: false });
  }
  return sid;
}

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

// 🚨 No email verification at all — account is fully usable immediately.
app.post('/signup', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).send('email and password required.');
  if (accounts[email]) return res.status(409).send('Account already exists.');

  accounts[email] = { password, note: '(created via plain signup)' };
  res.send(`Account created for ${email}. (No verification email was sent — this account is fully active right now.) <a href="/login">Log in</a>`);
});

app.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const account = accounts[email];
  if (!account || account.password !== password) {
    return res.status(401).send('Invalid credentials. <a href="/login">Back</a>');
  }
  const sid = ensureSession(req, res);
  sessions[sid] = email;
  res.redirect('/dashboard');
});

// Simulated "Sign in with Google" — genuinely verifies the identity
// (this part is fine), but see what happens when the email already
// has an account below.
app.get('/oauth/login', (req, res) => {
  const { identity } = req.query;

  // 🚨 If an account with this email already exists, silently log
  // into it — no check that this OAuth login is the one who actually
  // created/owns that account.
  if (!accounts[identity]) {
    accounts[identity] = { password: null, note: '(created via Google login)' };
  }

  const sid = ensureSession(req, res);
  sessions[sid] = identity;
  res.redirect('/dashboard');
});

app.get('/dashboard', (req, res) => {
  const sid = req.cookies.sessionId;
  const email = sid && sessions[sid];
  if (!email) return res.status(401).send('Not logged in.');
  const account = accounts[email];

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Dashboard</h1>
      <p>Logged in as: <b>${email}</b></p>
      <p>Account note: ${account.note}</p>
      ${account.password
        ? `<p style="color: green;"><b>FLAG{preemptive_takeover_medium_ok}</b><br>This account has a password set from a PLAIN SIGNUP, yet you just reached it via "Sign in with Google" — meaning both the original signup password AND Google login grant access to the same account, with no verification that they belong to the same person.</p>`
        : `<p>This account has no plain-signup password on it. Try pre-creating an account with this email BEFORE logging in via Google.</p>`
      }
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Account Takeover - Preemptive Unverified Email (medium) running at http://${HOST}:${PORT}`));
