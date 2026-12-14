/**
 * web-labs :: 01-auth :: 04-session-fixation (hard)
 *
 * The standard username/password login is now GENUINELY fixed: on
 * success it generates a brand new session ID, migrates the user onto
 * a fresh session object, and fully deletes the old session record —
 * the old ID stops working immediately.
 *
 * But this app also has a newer "magic link" passwordless login
 * feature (click an emailed link, get logged in — no password step).
 * That flow was clearly built by a different team, later, under time
 * pressure, and it authenticates whatever sessionId cookie is
 * currently present WITHOUT regenerating it — reintroducing the exact
 * same bug the main login flow already fixed. This mirrors how these
 * bugs really survive in mature codebases: newer/secondary auth
 * flows (SSO, magic links, "login with device") frequently get less
 * scrutiny than the primary login form.
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8303;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM = { username: 'admin', password: crypto.randomBytes(12).toString('hex') };

const sessions = {};      // sessionId -> { user }
const magicTokens = {};   // token -> username (pretend these were emailed)

magicTokens['demo-magic-token-abc123'] = VICTIM.username;

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

function ensureSession(req, res) {
  let sid = req.cookies.sessionId;
  if (!sid) sid = crypto.randomBytes(8).toString('hex');
  if (!sessions[sid]) sessions[sid] = { user: null };
  res.cookie('sessionId', sid, { httpOnly: false });
  return sid;
}

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => { ensureSession(req, res); res.sendFile(path.join(__dirname, 'public', 'login.html')); });

// ✅ FIXED — proper regeneration AND invalidation of the old session
app.post('/victim-logs-in', (req, res) => {
  const oldSid = ensureSession(req, res);

  const newSid = crypto.randomBytes(8).toString('hex');
  sessions[newSid] = { user: VICTIM.username };
  delete sessions[oldSid]; // old session is genuinely gone

  res.cookie('sessionId', newSid, { httpOnly: false });
  res.send(`Victim logged in via the normal form. New session: ${newSid}. Old session (${oldSid}) has been destroyed — try it, it won't work.`);
});

app.post('/login', (req, res) => {
  res.status(401).send('This form is a red herring. <a href="/login">Back</a>');
});

// 🚨 VULNERABLE — magic link login authenticates the CURRENT session
// cookie in place, without regenerating it.
app.get('/magic-login', (req, res) => {
  const { token } = req.query;
  const username = magicTokens[token];
  if (!username) return res.status(400).send('Invalid or expired magic link.');

  const sid = ensureSession(req, res); // keeps whatever ID was already present
  sessions[sid].user = username;
  res.send(`Magic link accepted. Logged in as ${username} using session ${sid} (no regeneration happened).`);
});

app.get('/dashboard', (req, res) => {
  const sid = req.cookies.sessionId;
  const session = sid && sessions[sid];
  if (!session || !session.user) {
    return res.status(401).send('Not logged in. <a href="/login">Login</a>');
  }
  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Welcome, ${session.user}</h1>
      <p style="color: green;"><b>FLAG{session_fixation_hard_ok}</b><br>You found the magic-link flow still has the fixation bug the main login form already fixed.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Session Fixation (hard) running at http://${HOST}:${PORT}`));
