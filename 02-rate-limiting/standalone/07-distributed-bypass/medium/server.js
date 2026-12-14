/**
 * web-labs :: 02-rate-limiting :: 07-distributed-bypass (medium)
 *
 * Rate limit now keys on BOTH IP (via X-Forwarded-For) AND User-Agent.
 * The team thought combining two signals would make it harder to rotate.
 * But both are client-controlled headers — you still control both and
 * can rotate both simultaneously on every request.
 *
 * Grounded in: Akamai 2024 credential stuffing report — residential
 * proxy networks + per-request UA rotation is the #1 bypass technique
 * observed against IP+UA combined rate limiters.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10602;
const HOST = '0.0.0.0';

const USERS = { admin: 'S3cret!' };
const counts = {};
const MAX = 5;

function getKey(req) {
  // 🚨 Both parts of the key are client-supplied headers
  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
  const ua = req.headers['user-agent'] || 'unknown';
  return `${ip}|${ua}`;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const key = getKey(req);
  const n = (counts[key] || 0) + 1;
  counts[key] = n;
  console.log(`[attempt] key=${key} count=${n}`);

  if (n > MAX) return res.status(429).send('Rate limited for this IP+UA combination.');

  const { username = '', password = '' } = req.body;
  if (USERS[username] === password) {
    return res.send(`
      <html><body style="font-family:sans-serif;max-width:600px;margin:60px auto;">
        <h1>Welcome, ${username}!</h1>
        <p style="color:green;"><b>FLAG{distributed_bypass_medium_ok}</b><br>
        You rotated both X-Forwarded-For and User-Agent simultaneously.</p>
      </body></html>
    `);
  }

  res.status(401).send(`Wrong credentials. Attempts for key: ${n}/${MAX}. <a href="/login">Try again</a>`);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Distributed Bypass (medium) running at http://${HOST}:${PORT}`));
