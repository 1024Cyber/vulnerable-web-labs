/**
 * web-labs :: 02-rate-limiting :: 07-distributed-bypass (easy)
 *
 * The rate limiter keys on User-Agent string only — no IP, no session.
 * Rotating the User-Agent header (which any HTTP client controls freely)
 * gives a fresh counter on every request. This is a real technique used
 * by credential stuffing toolkits to avoid detection.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10601;
const HOST = '0.0.0.0';

const USERS = { admin: 'S3cret!' };
const uaCounts = {};
const MAX = 5;

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  // 🚨 Rate limit key is the User-Agent — fully client-controlled
  const ua = req.headers['user-agent'] || 'unknown';
  const n = (uaCounts[ua] || 0) + 1;
  uaCounts[ua] = n;

  if (n > MAX) return res.status(429).send(`Rate limited for UA: "${ua.slice(0, 40)}..."`);

  const { username = '', password = '' } = req.body;
  if (USERS[username] === password) {
    return res.send(`
      <html><body style="font-family:sans-serif;max-width:600px;margin:60px auto;">
        <h1>Welcome, ${username}!</h1>
        <p style="color:green;"><b>FLAG{distributed_bypass_easy_ok}</b><br>
        You rotated User-Agent strings to defeat the per-UA rate limit.</p>
      </body></html>
    `);
  }

  res.status(401).send(`Wrong credentials. Attempts for this UA: ${n}/${MAX}. <a href="/login">Try again</a>`);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Distributed Bypass (easy) running at http://${HOST}:${PORT}`));
