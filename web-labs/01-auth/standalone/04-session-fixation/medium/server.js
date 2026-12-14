/**
 * web-labs :: 01-auth :: 04-session-fixation (medium)
 *
 * Looks fixed at first glance: the login handler DOES issue a brand
 * new sessionId cookie value after a successful login. Many teams stop
 * there and consider the bug closed.
 *
 * The real bug: the old (pre-login, attacker-fixed) session object is
 * never destroyed — instead of creating a fresh session record, the
 * code migrates the login state onto the OLD session object and then
 * just points a new ID at that same object too. Both the old fixed ID
 * and the new ID now resolve to the same authenticated session. This
 * "we regenerated the ID but forgot to invalidate the old one" pattern
 * is an extremely common real-world half-fix.
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8302;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM = { username: 'admin', password: crypto.randomBytes(12).toString('hex') };

const sessions = {}; // sessionId -> session object (may be shared by multiple IDs)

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

app.post('/victim-logs-in', (req, res) => {
  const oldSid = ensureSession(req, res);
  const oldSessionObj = sessions[oldSid];

  // "Fix": issue a new session ID on login...
  const newSid = crypto.randomBytes(8).toString('hex');
  oldSessionObj.user = VICTIM.username;

  // 🚨 ...but instead of creating an independent new session and
  // destroying the old one, the new ID is just pointed at the SAME
  // object. The old (attacker-fixed) ID still works.
  sessions[newSid] = oldSessionObj;

  res.cookie('sessionId', newSid, { httpOnly: false });
  res.send(`Victim (${VICTIM.username}) has "logged in". Server issued a new session ID (${newSid}) — but is the old one still valid?`);
});

app.post('/login', (req, res) => {
  res.status(401).send('This form is a red herring. <a href="/login">Back</a>');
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
      <p style="color: green;"><b>FLAG{session_fixation_medium_ok}</b><br>You proved the "regenerated" login still honors the original fixed session ID.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Session Fixation (medium) running at http://${HOST}:${PORT}`));
