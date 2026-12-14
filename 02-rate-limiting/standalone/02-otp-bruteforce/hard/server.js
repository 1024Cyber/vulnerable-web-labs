/**
 * web-labs :: 02-rate-limiting :: 02-otp-bruteforce (hard)
 *
 * Per-account rate limit (not per-session), enforced correctly — both
 * bypasses from earlier tiers are closed. The remaining bug: the OTP
 * verification request includes a parameter named "device_token" that
 * the rate limiter uses as a secondary key. The idea was to allow
 * legitimate trusted devices to have a slightly higher limit. The
 * implementation trusts the client to supply their own device_token,
 * and each unique device_token gets its own fresh counter.
 *
 * An attacker simply rotates the device_token value on every request
 * (UUID4, incrementing string, random bytes — anything novel) and
 * the counter never accumulates.
 *
 * This is the exact mechanism described in the $12,000 2FA bypass
 * writeup (June 2025): "I found an interesting parameter in the POST
 * request, which I'll call RAREPARA. This parameter was responsible
 * for enforcing the rate limit." Rotating RAREPARA bypassed the limit
 * entirely.
 */
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const PORT = process.env.PORT || 10103;
const HOST = '0.0.0.0';
const MAX_PER_ACCOUNT_DEVICE = 5;

const USERS = { jdoe: 'letmein' };
const pendingOtps = {};
const attempts = {}; // `${username}:${device_token}` -> count

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));
app.get('/otp', (req, res) => res.sendFile(path.join(__dirname, 'public', 'otp-hard.html')));

app.post('/login', (req, res) => {
  const { username = '', password = '' } = req.body;
  if (!USERS[username] || USERS[username] !== password) {
    return res.status(401).send('Invalid credentials. <a href="/login">Back</a>');
  }
  const code = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  pendingOtps[username] = { code, expires: Date.now() + 300_000 };
  console.log(`[OTP] ${username} → ${code}`);
  const dt = crypto.randomBytes(4).toString('hex');
  res.send(`Code "sent" (check console). <a href="/otp?user=${username}&device_token=${dt}">Enter code</a>`);
});

app.post('/verify-otp', (req, res) => {
  const { username = '', otp = '', device_token = 'default' } = req.body;
  const pending = pendingOtps[username];

  if (!pending || Date.now() > pending.expires) {
    return res.status(400).send('No valid pending OTP.');
  }

  // 🚨 Rate limit key includes client-supplied device_token
  const key = `${username}:${device_token}`;
  const n = (attempts[key] || 0) + 1;
  if (n > MAX_PER_ACCOUNT_DEVICE) {
    return res.status(429).send(`Too many attempts for this device. Rotate your device_token.`);
  }
  attempts[key] = n;

  if (otp !== pending.code) {
    return res.status(401).send(`Wrong code (attempt ${n}/${MAX_PER_ACCOUNT_DEVICE} for device_token=${device_token}). <a href="/otp?user=${username}&device_token=${device_token}">Try again</a>`);
  }

  delete pendingOtps[username];
  res.send(`
    <html><body style="font-family:sans-serif;max-width:600px;margin:60px auto;">
      <h1>Welcome, ${username}!</h1>
      <p style="color:green;"><b>FLAG{otp_bruteforce_hard_ok}</b><br>
      You rotated device_token to get unlimited attempts — the rate limit keyed on a client-supplied parameter.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] OTP Bruteforce (hard) running at http://${HOST}:${PORT}`));
