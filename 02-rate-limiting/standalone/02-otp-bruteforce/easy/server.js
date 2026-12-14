/**
 * web-labs :: 02-rate-limiting :: 02-otp-bruteforce (easy)
 *
 * Login works normally, but the 6-digit OTP second factor has no rate
 * limiting at all. An attacker who has valid credentials (or uses the
 * SQLi from category 1) can brute-force the 1-in-1,000,000 code.
 * With Burp Intruder at ~30 req/s, expected time to code = ~9 hours
 * at worst; a numeric-only 6-digit code with no limit is a known paid
 * finding on every major platform (MTN HackerOne #1060541, etc.).
 */
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const PORT = process.env.PORT || 10101;
const HOST = '0.0.0.0';

const USERS = { jdoe: 'letmein' };
const pendingOtps = {}; // username -> { code, expires }

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));
app.get('/otp', (req, res) => res.sendFile(path.join(__dirname, 'public', 'otp.html')));

app.post('/login', (req, res) => {
  const { username = '', password = '' } = req.body;
  if (!USERS[username] || USERS[username] !== password) {
    return res.status(401).send('Invalid credentials. <a href="/login">Back</a>');
  }
  const code = String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
  pendingOtps[username] = { code, expires: Date.now() + 300_000 };
  console.log(`[OTP] ${username} → ${code}`);
  res.send(`Code "sent" to ${username} (check server console). <a href="/otp?user=${username}">Enter code</a>`);
});

// 🚨 No rate limiting on OTP verification whatsoever
app.post('/verify-otp', (req, res) => {
  const { username = '', otp = '' } = req.body;
  const pending = pendingOtps[username];
  if (!pending) return res.status(400).send('No pending OTP. <a href="/login">Login first</a>');
  if (Date.now() > pending.expires) return res.status(401).send('OTP expired. <a href="/login">Try again</a>');
  if (otp !== pending.code) return res.status(401).send(`Wrong code. <a href="/otp?user=${username}">Try again</a>`);
  delete pendingOtps[username];
  res.send(`
    <html><body style="font-family:sans-serif;max-width:600px;margin:60px auto;">
      <h1>Welcome, ${username}!</h1>
      <p style="color:green;"><b>FLAG{otp_bruteforce_easy_ok}</b><br>
      You brute-forced the 6-digit OTP with no rate limit stopping you.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] OTP Bruteforce (easy) running at http://${HOST}:${PORT}`));
