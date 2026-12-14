/**
 * web-labs :: 01-auth :: 03-bruteforce-no-ratelimit (medium)
 *
 * Real rate limiting this time — 5 attempts per IP, then a 429. The bug:
 * the app derives "the client's IP" from the X-Forwarded-For header
 * instead of the actual TCP connection, and trusts it blindly (no
 * configured trusted-proxy list). Since the client fully controls that
 * header, rotating it resets the counter on every request.
 *
 * This is not a contrived bug — it matches real, recently disclosed
 * issues (e.g. CVE-2025-66482 in Misskey, CVE-2025-59152 in Litestar)
 * and numerous paid HackerOne/Bugcrowd reports using this exact technique.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8202;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_ATTEMPTS = 5;

const USERS = {
  jdoe: { password: 'sunshine' },
};

// key: "ip" -> attempt count
const attempts = {};

function getClientIp(req) {
  // 🚨 Trusts the client-supplied header directly, no trusted-proxy check
  const xff = req.headers['x-forwarded-for'];
  if (xff) return xff.split(',')[0].trim();
  return req.socket.remoteAddress;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const ip = getClientIp(req);
  const { username, password } = req.body || {};

  const count = attempts[ip] || 0;
  if (count >= MAX_ATTEMPTS) {
    return res.status(429).send('Too many attempts from your IP. Try again later.');
  }
  attempts[ip] = count + 1;

  console.log(`[attempt] ip=${ip} count=${attempts[ip]} username=${username} password=${password}`);

  const user = USERS[username];
  if (!user || user.password !== password) {
    return res.status(401).send('Invalid username or password. <a href="/login">Try again</a>');
  }

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Welcome, ${username}</h1>
      <p style="color: green;"><b>FLAG{bruteforce_medium_ok}</b><br>You rotated the X-Forwarded-For header to reset the rate-limit counter each request.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Brute Force (medium) running at http://${HOST}:${PORT}`));
