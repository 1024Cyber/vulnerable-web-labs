/**
 * web-labs :: 01-auth :: 11-account-takeover-email (easy)
 *
 * "Identity Injection." Real OAuth flows are supposed to work like
 * this: the server exchanges the code for a token, then calls the
 * PROVIDER's own userinfo endpoint SERVER-SIDE to find out who the
 * token actually belongs to. This app cuts a corner: it has the
 * client fetch the provider profile and POST the profile fields
 * (including "email") back to /complete-login — and the server just
 * trusts whatever email is in that POST body, rather than
 * re-verifying it against the access token itself.
 *
 * An attacker who legitimately authenticates as themselves still gets
 * a perfectly real, valid access token — they just lie about which
 * email that token belongs to when reporting it back.
 *
 * This matches a real disclosed report almost exactly: an attacker
 * intercepted an OAuth profile POST request and simply changed the
 * "email" field to a victim's email, landing on the victim's account
 * with no password and no confirmation.
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 9001;
const HOST = process.env.HOST || '0.0.0.0';

const validTokens = {};   // token -> real identity (set at genuine auth time)
const accounts = { 'victim@company.com': { name: 'Victim' } }; // pre-existing victim account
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

// Simulated OAuth provider — genuinely authenticates whichever identity
// you actually control, and issues a real, valid token for THAT identity.
app.get('/oauth/authorize', (req, res) => {
  const { identity } = req.query;
  const token = crypto.randomBytes(8).toString('hex');
  validTokens[token] = identity; // token really does belong to this identity
  res.redirect(`/oauth/callback?access_token=${token}`);
});

app.get('/oauth/callback', (req, res) => res.sendFile(path.join(__dirname, 'public', 'callback.html')));

// 🚨 VULNERABLE — trusts the client-supplied "email" field directly,
// only checks that access_token is SOME valid token, not that it
// belongs to the email being claimed.
app.post('/complete-login', (req, res) => {
  const { access_token, email } = req.body || {};
  if (!validTokens[access_token]) {
    return res.status(401).json({ error: 'invalid access token' });
  }

  if (!accounts[email]) accounts[email] = { name: email.split('@')[0] };

  const sid = ensureSession(req, res);
  sessions[sid] = email;
  res.json({ message: 'logged in', email });
});

app.get('/dashboard', (req, res) => {
  const sid = req.cookies.sessionId;
  const email = sid && sessions[sid];
  if (!email) return res.status(401).send('Not logged in.');

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Dashboard</h1>
      <p>Logged in as: <b>${email}</b></p>
      ${email === 'victim@company.com'
        ? `<p style="color: green;"><b>FLAG{identity_injection_easy_ok}</b><br>Your access token really belongs to a different identity — you just claimed to be victim@company.com in the request body.</p>`
        : `<p>Try authenticating as yourself, then claiming a different email when completing login.</p>`
      }
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Account Takeover - Identity Injection (easy) running at http://${HOST}:${PORT}`));
