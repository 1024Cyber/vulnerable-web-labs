/**
 * web-labs :: 02-rate-limiting :: 02-otp-bruteforce (medium)
 *
 * OTP verification is now rate-limited: 10 attempts per session.
 * Sounds reasonable. The bug: the session used for tracking is the
 * pre-OTP unauthenticated session — and any client can get a fresh
 * session by simply not sending a session cookie (the server creates
 * a new one automatically). Session creation itself is unlimited.
 *
 * An attacker can get 10 guesses, start a fresh session, get 10 more,
 * indefinitely — as long as the OTP token itself is still valid.
 * Shrinking the code to 4 digits for lab scale (space of 10,000).
 */
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const PORT = process.env.PORT || 10102;
const HOST = '0.0.0.0';
const MAX_ATTEMPTS_PER_SESSION = 10;

const USERS = { jdoe: 'letmein' };
const pendingOtps = {}; // username -> { code, expires }
const sessionAttempts = {}; // sessionId -> count

const app = express();
app.use(express.urlencoded({ extended: true }));

// Minimal session via plain cookie — no cookie-parser dep needed
function getOrCreateSession(req, res) {
  const match = (req.headers.cookie || '').match(/sess=([a-f0-9]+)/);
  let sid = match ? match[1] : null;
  if (!sid) {
    sid = crypto.randomBytes(8).toString('hex');
    res.setHeader('Set-Cookie', `sess=${sid}; Path=/; HttpOnly=false`);
  }
  return sid;
}

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));
app.get('/otp', (req, res) => res.sendFile(path.join(__dirname, 'public', 'otp.html')));

app.post('/login', (req, res) => {
  const { username = '', password = '' } = req.body;
  if (!USERS[username] || USERS[username] !== password) {
    return res.status(401).send('Invalid credentials. <a href="/login">Back</a>');
  }
  // 4-digit code for lab scale
  const code = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  pendingOtps[username] = { code, expires: Date.now() + 300_000 };
  console.log(`[OTP] ${username} → ${code}`);
  res.send(`Code "sent" to ${username} (check console). <a href="/otp?user=${username}">Enter code</a>`);
});

app.post('/verify-otp', (req, res) => {
  const sid = getOrCreateSession(req, res);
  const { username = '', otp = '' } = req.body;
  const pending = pendingOtps[username];

  if (!pending || Date.now() > pending.expires) {
    return res.status(400).send('No valid pending OTP.');
  }

  // 🚨 Rate limit per session — but sessions are free to create
  const n = (sessionAttempts[sid] || 0) + 1;
  if (n > MAX_ATTEMPTS_PER_SESSION) {
    return res.status(429).send(`Too many attempts for this session. <br>
      <a href="/otp?user=${username}">Start fresh session</a> (drop the cookie)`);
  }
  sessionAttempts[sid] = n;

  if (otp !== pending.code) {
    return res.status(401).send(`Wrong code. Session attempts: ${n}/${MAX_ATTEMPTS_PER_SESSION}. <a href="/otp?user=${username}">Try again</a>`);
  }

  delete pendingOtps[username];
  res.send(`
    <html><body style="font-family:sans-serif;max-width:600px;margin:60px auto;">
      <h1>Welcome, ${username}!</h1>
      <p style="color:green;"><b>FLAG{otp_bruteforce_medium_ok}</b><br>
      You rotated fresh sessions to bypass the per-session attempt cap.</p>
    </body></html>
  `);
});

app.use(express.static(path.join(__dirname, 'public')));
app.listen(PORT, HOST, () => console.log(`[web-labs] OTP Bruteforce (medium) running at http://${HOST}:${PORT}`));
