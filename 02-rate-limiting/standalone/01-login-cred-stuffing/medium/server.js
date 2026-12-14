/**
 * web-labs :: 02-rate-limiting :: 01-login-cred-stuffing (medium)
 *
 * A real 5-attempt rate limit is in place. But the app resolves
 * "the client's IP" from X-Real-IP — a header typically set by nginx
 * in reverse-proxy setups — without verifying that the request actually
 * came through a trusted proxy. Since any client can set that header,
 * rotating it resets the attempt counter on every request.
 *
 * Grounded in: 65% of credential stuffing groups in Akamai's 2024
 * report use IP header spoofing as their primary rate-limit bypass.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10002;
const HOST = '0.0.0.0';
const MAX = 5;

const USERS = { alice: 'sunshine99', bob: 'letmein123', admin: 'S3cr3t-Admin!' };
const counts = {}; // ip -> attempts

function getIp(req) {
  // 🚨 trusts X-Real-IP with no proxy validation
  return req.headers['x-real-ip'] || req.socket.remoteAddress;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const ip = getIp(req);
  const { username = '', password = '' } = req.body;
  const n = (counts[ip] || 0) + 1;
  counts[ip] = n;
  console.log(`[attempt] ip=${ip} count=${n} user=${username}`);
  if (n > MAX) return res.status(429).send('Too many attempts. Try again later.');
  if (USERS[username] && USERS[username] === password) {
    return res.send(`
      <html><body style="font-family:sans-serif;max-width:600px;margin:60px auto;">
        <h1>Welcome, ${username}!</h1>
        <p style="color:green;"><b>FLAG{cred_stuffing_medium_ok}</b><br>
        You rotated X-Real-IP to defeat the per-IP rate limit.</p>
      </body></html>
    `);
  }
  res.status(401).send(`Invalid credentials. Attempts from ${ip}: ${n}/${MAX}. <a href="/login">Try again</a>`);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Login Cred Stuffing (medium) running at http://${HOST}:${PORT}`));
