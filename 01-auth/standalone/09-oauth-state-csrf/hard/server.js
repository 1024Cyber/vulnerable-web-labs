/**
 * web-labs :: 01-auth :: 09-oauth-state-csrf (hard)
 *
 * The medium tier's bug is genuinely fixed: "state" is now stored
 * per-session (keyed by this app's own sessionId cookie, set BEFORE
 * the redirect to the IdP) and checked against that specific session
 * at callback time — not a global pool. Login CSRF via state reuse no
 * longer works.
 *
 * The remaining bug: /login/google supports a "redirect_uri" override
 * — a convenience feature so different parts of the app can send users
 * back to different places post-login. That client-supplied value gets
 * threaded through to the simulated OAuth provider as the actual OAuth
 * redirect_uri, validated only with a naive substring check (does the
 * string CONTAIN our trusted host somewhere?) instead of real origin
 * parsing. An attacker can craft a redirect_uri that satisfies that
 * check while actually pointing at their own server, tricking a victim
 * (who completes a perfectly normal, real login) into leaking their
 * authorization code to the attacker instead of to this app.
 *
 * Because "state" and "code" aren't cryptographically bound to each
 * other in this flow (state only proves who's making THIS request; the
 * code proves who authorized THAT identity) an attacker who has ANY
 * valid state for their own session can pair it with a victim's leaked
 * code and get logged in as the victim. This combination — weak
 * redirect_uri validation plus no code/state binding — mirrors real
 * disclosed reports of OAuth code/token leakage via redirect_uri.
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8803;
const HOST = process.env.HOST || '0.0.0.0';
const TRUSTED_HOST = `localhost:${PORT}`;

const pendingCodes = {};        // code -> identity
const sessionStates = {};       // sessionId -> expected state (✅ per-session now)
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
  const sid = ensureSession(req, res);
  const state = crypto.randomBytes(8).toString('hex');
  sessionStates[sid] = state; // ✅ bound to THIS session, not a global pool

  // 🚨 client can override where the OAuth provider sends the code back to
  const defaultRedirect = `http://localhost:${PORT}/oauth/callback`;
  const requestedRedirect = req.query.redirect_uri || defaultRedirect;

  // 🚨 "validation" is a naive substring check, not real origin parsing
  const redirectUri = requestedRedirect.includes(TRUSTED_HOST) ? requestedRedirect : defaultRedirect;

  res.redirect(`/oauth/authorize?client_id=demo-app&redirect_uri=${encodeURIComponent(redirectUri)}&identity=${req.query.identity || 'you'}&state=${state}`);
});

app.get('/oauth/authorize', (req, res) => {
  const { redirect_uri, identity, state } = req.query;
  const code = crypto.randomBytes(8).toString('hex');
  pendingCodes[code] = identity;
  res.redirect(`${redirect_uri}${redirect_uri.includes('?') ? '&' : '?'}code=${code}&state=${state}`);
});

app.get('/oauth/callback', (req, res) => {
  const { code, state } = req.query;
  const sid = ensureSession(req, res);

  // ✅ state is checked against THIS session's own expected value
  if (!state || sessionStates[sid] !== state) {
    return res.status(400).send('Invalid state for this session.');
  }
  delete sessionStates[sid];

  const identity = pendingCodes[code];
  if (!identity) return res.status(400).send('Invalid or already-used code.');
  delete pendingCodes[code];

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
      ${identity === 'victim@company.com'
        ? `<p style="color: green;"><b>FLAG{oauth_csrf_hard_ok}</b><br>You leaked victim's real authorization code via redirect_uri, then redeemed it under your own properly-issued state.</p>`
        : `<p>state is now session-bound — find the other way this app leaks a code.</p>`
      }
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] OAuth Code Theft via redirect_uri (hard) running at http://${HOST}:${PORT}`));
