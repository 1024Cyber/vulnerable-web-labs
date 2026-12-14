/**
 * web-labs :: 02-rate-limiting :: 03-password-reset-exhaustion (medium)
 *
 * Rate limit fixed: max 3 reset requests per IP per hour.
 * But the token is a 6-digit numeric code (1M combinations) with a
 * 24-hour expiry window. The VERIFICATION endpoint has no rate limit.
 * An attacker can request a token once, then brute-force the code
 * space on /reset — the limiting only applies to requesting new tokens,
 * not to guessing them. With 1M guesses at Burp Intruder speed
 * (~50/s), worst-case is ~5.5 hours — well within the 24h window.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10202;
const HOST = '0.0.0.0';

const USERS = { admin: 'realpassword', jdoe: 'letmein' };
const resetTokens = {};
const requestCounts = {}; // ip -> { count, windowStart }
const WINDOW_MS = 3600_000;
const MAX_REQUESTS = 3;

function getIp(req) { return req.socket.remoteAddress; }

function checkRequestLimit(ip) {
  const now = Date.now();
  if (!requestCounts[ip] || now - requestCounts[ip].windowStart > WINDOW_MS) {
    requestCounts[ip] = { count: 0, windowStart: now };
  }
  requestCounts[ip].count++;
  return requestCounts[ip].count <= MAX_REQUESTS;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/forgot'));
app.get('/forgot', (req, res) => res.sendFile(path.join(__dirname, 'public', 'forgot.html')));
app.get('/reset', (req, res) => res.sendFile(path.join(__dirname, 'public', 'reset.html')));

app.post('/forgot', (req, res) => {
  const ip = getIp(req);
  if (!checkRequestLimit(ip)) {
    return res.status(429).send('Too many reset requests. Try again in an hour.');
  }
  const { email = '' } = req.body;
  const token = String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
  const user = Object.keys(USERS).find(u => u + '@lab.local' === email);
  if (user) {
    // 🚨 Token valid for 24 hours — huge window for offline brute force
    resetTokens[token] = { user, expires: Date.now() + 86_400_000 };
    console.log(`[RESET] ${email} → token: ${token} (valid 24h)`);
  }
  res.send(`If that account exists, a 6-digit reset code was sent (check server console). <a href="/reset">Enter code</a>`);
});

// 🚨 No rate limit on verification — unlimited guesses against the token space
app.post('/reset', (req, res) => {
  const { token = '', newpass = '' } = req.body;
  const entry = resetTokens[token];
  if (!entry || Date.now() > entry.expires) {
    return res.status(401).send(`Invalid or expired token. <a href="/reset">Try again</a>`);
  }
  USERS[entry.user] = newpass;
  delete resetTokens[token];
  res.send(`
    <html><body style="font-family:sans-serif;max-width:600px;margin:60px auto;">
      <h1>Password reset for ${entry.user}</h1>
      <p style="color:green;"><b>FLAG{reset_exhaustion_medium_ok}</b><br>
      Request rate was limited — but verification wasn't. 6-digit + 24h expiry = brute-forceable.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Password Reset Exhaustion (medium) running at http://${HOST}:${PORT}`));
