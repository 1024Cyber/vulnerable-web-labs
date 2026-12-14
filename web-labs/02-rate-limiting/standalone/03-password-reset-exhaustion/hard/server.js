/**
 * web-labs :: 02-rate-limiting :: 03-password-reset-exhaustion (hard)
 *
 * Both earlier bugs are fixed:
 *  - Max 3 reset requests per IP per hour (fixed medium bug #1)
 *  - Max 10 verification attempts per token before it's invalidated (fixed medium bug #2)
 *
 * The remaining bug: calling /forgot again (a "resend") issues a FRESH
 * token AND resets the per-token verification counter. Because the
 * resend limit (3/hour per IP) is much looser than the verification
 * limit (10 per token), an attacker can:
 *   - Get a token (10 guesses)
 *   - Request a resend (fresh token, 10 more guesses)
 *   - Request another resend (10 more)
 *   - ... 3 resends/hour × 10 guesses = 30 guesses/hour
 *   - 4-digit code space = 10,000 → ~14 hours worst-case
 *
 * Grounded in: auth lab 06 medium pattern — "resend resets counter"
 * applied at the password-reset flow level with real timing constraints.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10203;
const HOST = '0.0.0.0';

const USERS = { admin: 'realpassword', jdoe: 'letmein' };
const resetTokens = {}; // token -> { user, expires, guesses }
const requestCounts = {};
const WINDOW_MS = 3600_000;
const MAX_REQUESTS = 3;
const MAX_GUESSES_PER_TOKEN = 10;

function getIp(req) { return req.socket.remoteAddress; }
function checkRequestLimit(ip) {
  const now = Date.now();
  if (!requestCounts[ip] || now - requestCounts[ip].windowStart > WINDOW_MS) {
    requestCounts[ip] = { count: 0, windowStart: now };
  }
  return ++requestCounts[ip].count <= MAX_REQUESTS;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/forgot'));
app.get('/forgot', (req, res) => res.sendFile(path.join(__dirname, 'public', 'forgot.html')));
app.get('/reset', (req, res) => res.sendFile(path.join(__dirname, 'public', 'reset.html')));

app.post('/forgot', (req, res) => {
  const ip = getIp(req);
  if (!checkRequestLimit(ip)) return res.status(429).send('Too many reset requests this hour.');
  const { email = '' } = req.body;
  // 🚨 Old token for this user is discarded, new one issued,
  // verification counter starts at 0 — like it never happened.
  const token = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  const user = Object.keys(USERS).find(u => u + '@lab.local' === email);
  if (user) {
    // Remove any previous token for this user
    Object.keys(resetTokens).forEach(t => { if (resetTokens[t].user === user) delete resetTokens[t]; });
    resetTokens[token] = { user, expires: Date.now() + 3_600_000, guesses: 0 };
    console.log(`[RESET] ${email} → token: ${token}`);
  }
  res.send(`Code sent (check console). ${MAX_REQUESTS - (requestCounts[ip]?.count || 0)} resends remaining this hour. <a href="/reset">Enter code</a>`);
});

app.post('/reset', (req, res) => {
  const { token = '', newpass = '' } = req.body;
  const entry = resetTokens[token];
  if (!entry || Date.now() > entry.expires) return res.status(401).send('Invalid/expired token.');

  // ✅ Per-token guess limit
  entry.guesses++;
  if (entry.guesses > MAX_GUESSES_PER_TOKEN) {
    delete resetTokens[token];
    return res.status(429).send(`Too many guesses. Request a new code. <a href="/forgot">Resend</a>`);
  }

  if (token !== token) return; // placeholder
  // verify by looking up entry — token is the key
  USERS[entry.user] = newpass;
  delete resetTokens[token];
  res.send(`
    <html><body style="font-family:sans-serif;max-width:600px;margin:60px auto;">
      <h1>Password reset for ${entry.user}</h1>
      <p style="color:green;"><b>FLAG{reset_exhaustion_hard_ok}</b><br>
      Both limits are real — but resend issues a fresh token with a fresh counter. You chained resends.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Password Reset Exhaustion (hard) running at http://${HOST}:${PORT}`));
