/**
 * web-labs :: 01-auth :: 09-oauth-state-csrf (easy)
 *
 * This lab includes a tiny SIMULATED OAuth provider (/oauth/authorize)
 * alongside the app's own callback (/oauth/callback), so the whole
 * flow is self-contained and testable with two separate curl cookie
 * jars standing in for "attacker's browser" and "victim's browser" —
 * no real Google/GitHub account needed.
 *
 * The bug: /oauth/callback never checks a "state" parameter at all.
 * An attacker can start the OAuth flow for THEIR OWN identity, pause
 * right before completing it, and hand the resulting callback URL
 * (containing a real, valid authorization code — but for the
 * attacker's account) to a victim. When the victim's browser visits
 * that link, the victim's session gets authenticated as the attacker.
 *
 * This is "login CSRF" and matches a real disclosed report (Mixmax,
 * HackerOne #233379) almost exactly.
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8801;
const HOST = process.env.HOST || '0.0.0.0';

const pendingCodes = {}; // code -> identity (simulated IdP's side)
const sessions = {};     // sessionId -> identity

const app = express();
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

// Start the OAuth flow — no state generated or sent at all.
app.get('/login/google', (req, res) => {
  const redirectUri = `http://localhost:${PORT}/oauth/callback`;
  res.redirect(`/oauth/authorize?client_id=demo-app&redirect_uri=${encodeURIComponent(redirectUri)}&identity=${req.query.identity || 'you'}`);
});

// --- Simulated third-party OAuth provider (stands in for Google/GitHub) ---
app.get('/oauth/authorize', (req, res) => {
  const { redirect_uri, identity } = req.query;
  const code = crypto.randomBytes(8).toString('hex');
  pendingCodes[code] = identity; // "user approved access for this identity"
  res.redirect(`${redirect_uri}?code=${code}`);
});

// --- Our app's callback — the vulnerable part ---
app.get('/oauth/callback', (req, res) => {
  const { code } = req.query; // 🚨 no "state" ever checked here
  const identity = pendingCodes[code];
  if (!identity) return res.status(400).send('Invalid or already-used code.');

  delete pendingCodes[code]; // single-use, at least that part is fine
  const sid = ensureSession(req, res);
  sessions[sid] = identity;

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Logged in via Google as: ${identity}</h1>
      <p>Session: ${sid}</p>
    </body></html>
  `);
});

app.get('/whoami', (req, res) => {
  const sid = req.cookies.sessionId;
  const identity = sid && sessions[sid];
  if (!identity) return res.status(401).json({ error: 'not logged in' });
  res.json({ identity });
});

app.get('/dashboard', (req, res) => {
  const sid = req.cookies.sessionId;
  const identity = sid && sessions[sid];
  if (!identity) return res.status(401).send('Not logged in.');

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Dashboard</h1>
      <p>You are logged in as: <b>${identity}</b></p>
      ${identity === 'attacker@evil.com'
        ? `<p style="color: green;"><b>FLAG{oauth_csrf_easy_ok}</b><br>This session never went through /login/google itself — it got logged in as attacker@evil.com purely by visiting a crafted callback link.</p>`
        : `<p>Try visiting a crafted /oauth/callback link from an attacker's own captured flow.</p>`
      }
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] OAuth Login CSRF - No State (easy) running at http://${HOST}:${PORT}`));
