/**
 * web-labs :: 02-rate-limiting :: 04-registration-spam (medium)
 * Rate limit of 3 signups per IP. Bypass via X-Forwarded-For, same
 * pattern as login cred-stuffing medium but applied to signup.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10302;
const HOST = '0.0.0.0';

const accounts = {};
const ipCounts = {};
const MAX = 3;
let total = 0;

function getIp(req) {
  // 🚨 trusts X-Forwarded-For
  const xff = req.headers['x-forwarded-for'];
  return xff ? xff.split(',')[0].trim() : req.socket.remoteAddress;
}

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/signup'));
app.get('/signup', (req, res) => res.sendFile(path.join(__dirname, 'public', 'signup.html')));

app.post('/api/signup', (req, res) => {
  const ip = getIp(req);
  const n = (ipCounts[ip] || 0) + 1;
  if (n > MAX) return res.status(429).json({ error: `Rate limited. IP: ${ip}` });
  ipCounts[ip] = n;
  const { username, email, password } = req.body || {};
  if (!username || !email || !password) return res.status(400).json({ error: 'missing fields' });
  if (accounts[username]) return res.status(409).json({ error: 'username taken' });
  accounts[username] = { email, password };
  total++;
  console.log(`[SIGNUP #${total}] ip=${ip} count=${n} username=${username}`);
  res.json({ ok: true, total_accounts: total });
});

app.get('/stats', (req, res) => {
  if (total >= 15) {
    return res.json({ total, flag: 'FLAG{registration_spam_medium_ok}', note: 'You rotated X-Forwarded-For to bypass the per-IP limit.' });
  }
  res.json({ total, note: `Need ${15 - total} more accounts. Rotate X-Forwarded-For to bypass the limit.` });
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Registration Spam (medium) running at http://${HOST}:${PORT}`));
