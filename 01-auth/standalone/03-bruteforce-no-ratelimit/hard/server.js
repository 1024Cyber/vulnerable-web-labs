/**
 * web-labs :: 01-auth :: 03-bruteforce-no-ratelimit (hard)
 *
 * The medium tier's bug is fixed here — IP is taken from the real
 * socket connection, X-Forwarded-For is ignored entirely. Locked to
 * 5 attempts per account, properly.
 *
 * The remaining bug: the attempt counter is checked, THEN (after an
 * async step meant to simulate a real DB write) incremented. If several
 * login requests arrive concurrently, they can all read the counter
 * before any of them have written their increment back — all of them
 * see "under the limit" and get a real credential check, blowing past
 * the intended 5-attempt cap in a single burst.
 *
 * This is a textbook TOCTOU race condition and mirrors real, paid
 * bug bounty reports (and PortSwigger's own Race Conditions lab) where
 * "send several login requests in parallel" defeats an otherwise
 * correct-looking rate limiter.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8203;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_ATTEMPTS = 5;

const USERS = {
  jdoe: { password: 'trustno1' },
};

const attempts = {}; // key: real IP -> count

function getClientIp(req) {
  // ✅ Fixed — ignores X-Forwarded-For, uses the actual connection
  return req.socket.remoteAddress;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', async (req, res) => {
  const ip = getClientIp(req);
  const { username, password } = req.body || {};

  const current = attempts[ip] || 0;
  if (current >= MAX_ATTEMPTS) {
    return res.status(429).send('Too many attempts. Try again later.');
  }

  // 🚨 Simulated async work (e.g. writing the attempt to a database)
  // happens BEFORE the counter is actually incremented — this is the
  // race window. Every request that arrives while this is in flight
  // still sees the pre-increment count.
  await new Promise((resolve) => setTimeout(resolve, 300));
  attempts[ip] = current + 1;

  console.log(`[attempt] ip=${ip} count=${attempts[ip]} username=${username} password=${password}`);

  const user = USERS[username];
  if (!user || user.password !== password) {
    return res.status(401).send('Invalid username or password. <a href="/login">Try again</a>');
  }

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Welcome, ${username}</h1>
      <p style="color: green;"><b>FLAG{bruteforce_hard_ok}</b><br>You beat the rate limit with a race condition — parallel requests all landed inside the same check-then-increment window.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Brute Force (hard) running at http://${HOST}:${PORT}`));
