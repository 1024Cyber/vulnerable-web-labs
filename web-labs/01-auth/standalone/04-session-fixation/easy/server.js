/**
 * web-labs :: 01-auth :: 04-session-fixation (easy)
 *
 * Classic session fixation:
 *  1. The server accepts ANY client-supplied sessionId cookie value —
 *     it doesn't have to be one the server generated.
 *  2. The login handler never regenerates the session ID after a
 *     successful login — whatever ID you walked in with is still the
 *     ID that's now authenticated.
 *
 * This matches numerous real disclosed reports (Nextcloud, Acronis,
 * ReddAPI, and others) worded almost exactly as: "the application does
 * not set a new Session ID in the cookie after login."
 *
 * To make the attack fully demonstrable without needing two real
 * browsers, this lab includes a /victim-logs-in endpoint that simulates
 * "the victim" clicking your crafted link (using whatever sessionId
 * cookie is currently set) and logging in with their own real
 * credentials — which you, the attacker, never see or need to know.
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8301;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM = { username: 'admin', password: crypto.randomBytes(12).toString('hex') }; // attacker never gets this

const sessions = {}; // sessionId -> { user }

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

function ensureSession(req, res) {
  let sid = req.cookies.sessionId;
  if (!sid) {
    sid = crypto.randomBytes(8).toString('hex');
  }
  // 🚨 Whatever sessionId the client sends — server-generated or
  // attacker-supplied — is accepted and tracked as-is.
  if (!sessions[sid]) sessions[sid] = { user: null };
  res.cookie('sessionId', sid, { httpOnly: false }); // not HttpOnly so you can inspect/set it easily for this lab
  return sid;
}

app.get('/', (req, res) => res.redirect('/login'));

app.get('/login', (req, res) => {
  ensureSession(req, res);
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// Simulates the victim clicking your crafted link and logging in for real.
// The attacker calling this never learns the password — it's checked
// server-side only, exactly like a real victim's browser would.
app.post('/victim-logs-in', (req, res) => {
  const sid = ensureSession(req, res);
  // 🚨 No regeneration — the session that gets authenticated is the
  // SAME sessionId the attacker chose and handed to the victim.
  sessions[sid].user = VICTIM.username;
  res.send(`Victim (${VICTIM.username}) has "logged in" using session ${sid}. You (the attacker) don't know their password — you don't need it.`);
});

app.post('/login', (req, res) => {
  const sid = ensureSession(req, res);
  const { username, password } = req.body || {};
  if (username === VICTIM.username && password === VICTIM.password) {
    sessions[sid].user = VICTIM.username;
    return res.redirect('/dashboard');
  }
  res.status(401).send('Invalid credentials (this form is a red herring — you are not meant to know the real password). <a href="/login">Back</a>');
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
      <p style="color: green;"><b>FLAG{session_fixation_easy_ok}</b><br>You accessed the admin's session using a sessionId you chose yourself, without ever knowing their password.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Session Fixation (easy) running at http://${HOST}:${PORT}`));
