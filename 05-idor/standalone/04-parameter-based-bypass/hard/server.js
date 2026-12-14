/**
 * web-labs :: 05-idor :: Parameter-Based Bypass — Hard
 *
 * AccountPortal's lookup endpoint checks ownership before fetching
 * data. The bug is HTTP Parameter Pollution: when `?id=` is repeated,
 * the ownership-check code and the data-fetch code parse the query
 * string through two different mechanisms — and disagree about which
 * duplicate value wins.
 *
 * 🚨 VULNERABLE: the auth-adjacent check re-parses the raw query string
 * with `URLSearchParams`, which returns the FIRST `id=` value for
 * duplicates. The route handler reads Express's own `req.query.id`,
 * which (via the `qs` parser) becomes an ARRAY for duplicate keys —
 * and takes the LAST element.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13303;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
const accounts = [{ id: 1, balance: 184302.55, notes: 'FLAG{param_bypass_hard_ok}' }];
let nextUserId = 2;
const tokens = {};

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const t = header.startsWith('Bearer ') ? header.slice(7) : null;
  const userId = t && tokens[t];
  if (!userId) return res.status(401).json({ error: 'missing or invalid token' });
  req.userId = userId;
  next();
}

// 🚨 VULNERABLE — parses the RAW query string itself; URLSearchParams.get()
// returns the FIRST value when a key repeats.
function checkOwnership(req, res, next) {
  const rawQuery = req.url.split('?')[1] || '';
  const claimed = new URLSearchParams(rawQuery).get('id');
  if (Number(claimed) !== req.userId) return res.status(403).json({ error: 'forbidden' });
  next();
}

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🏦 AccountPortal — Parameter-Based Bypass (Hard)</h1>
    <p>GET /api/accounts/lookup?id=&lt;n&gt;</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  if (users.some((u) => u.username === username)) return res.status(409).json({ error: 'username taken' });
  const id = nextUserId++;
  users.push({ id, username, password });
  accounts.push({ id, balance: 0, notes: '(nothing interesting here)' });
  res.json({ status: 'registered', id });
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = users.find((u) => u.username === username && u.password === password);
  if (!user) return res.status(401).json({ error: 'invalid credentials' });
  const token = crypto.randomBytes(16).toString('hex');
  tokens[token] = user.id;
  res.json({ status: 'ok', token, userId: user.id });
});

app.get('/api/accounts/lookup', auth, checkOwnership, (req, res) => {
  // 🚨 VULNERABLE — Express/qs turns a repeated `?id=` into an array;
  // this takes the LAST element, while checkOwnership above validated
  // only the FIRST.
  let id = req.query.id;
  if (Array.isArray(id)) id = id[id.length - 1];
  const account = accounts.find((a) => a.id === Number(id));
  if (!account) return res.status(404).json({ error: 'not found' });
  res.json(account);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[AccountPortal] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[AccountPortal] Visit http://localhost:' + PORT + ' to begin.\n');
});
