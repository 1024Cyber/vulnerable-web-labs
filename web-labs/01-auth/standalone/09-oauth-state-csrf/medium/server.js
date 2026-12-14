/**
 * web-labs :: 01-auth :: 09-oauth-state-csrf (medium)
 *
 * This looks properly fixed: /login/google now generates a real random
 * "state" value, sends it through the OAuth flow, and /oauth/callback
 * checks that the returned state matches something the server issued.
 *
 * The bug: the server tracks issued states in one GLOBAL pool, not per
 * browser session. The check is "was this state ever issued by us?" —
 * not "was this state issued to the specific session making this
 * callback request?" That second check is what actually makes state
 * work as CSRF protection, and it's the part that's missing here.
 *
 * An attacker can still start their own flow (getting a real, validly
 * "issued" state + a code for their own identity), hand the full
 * callback URL to a victim, and the victim's browser — a completely
 * different session — sails through the state check anyway.
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8802;
const HOST = process.env.HOST || '0.0.0.0';

const pendingCodes = {};        // code -> identity
const issuedStates = new Set(); // 🚨 global pool, not tied to any session
const sessions = {};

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

app.get('/login/google', (req, res) => {
  const state = crypto.randomBytes(8).toString('hex');
  issuedStates.add(state); // 🚨 not associated with this request's session at all
  const redirectUri = `http://localhost:${PORT}/oauth/callback`;
  res.redirect(`/oauth/authorize?client_id=demo-app&redirect_uri=${encodeURIComponent(redirectUri)}&identity=${req.query.identity || 'you'}&state=${state}`);
});

app.get('/oauth/authorize', (req, res) => {
  const { redirect_uri, identity, state } = req.query;
  const code = crypto.randomBytes(8).toString('hex');
  pendingCodes[code] = identity;
  res.redirect(`${redirect_uri}?code=${code}&state=${state}`);
});

app.get('/oauth/callback', (req, res) => {
  const { code, state } = req.query;

  // ✅ state IS checked...
  if (!state || !issuedStates.has(state)) {
    return res.status(400).send('Invalid or missing state parameter.');
  }
  issuedStates.delete(state); // single-use at least

  const identity = pendingCodes[code];
  if (!identity) return res.status(400).send('Invalid or already-used code.');
  delete pendingCodes[code];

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
        ? `<p style="color: green;"><b>FLAG{oauth_csrf_medium_ok}</b><br>The state check passed even though it was never issued to this specific session.</p>`
        : `<p>state is checked now — find out what it's actually NOT checking.</p>`
      }
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] OAuth Login CSRF - State Not Session-Bound (medium) running at http://${HOST}:${PORT}`));
