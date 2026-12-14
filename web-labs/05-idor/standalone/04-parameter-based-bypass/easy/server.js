/**
 * web-labs :: 05-idor :: Parameter-Based Bypass — Easy
 *
 * AccountPortal checks that the account id in the URL path belongs to
 * you. It also honors a leftover `?id=` query override — originally
 * added for internal debugging — which nobody remembered to remove, and
 * which is never itself checked against anything.
 *
 * 🚨 VULNERABLE: the CHECKED value (`req.params.id`) and the value
 * actually USED to fetch data (`req.query.id` when present) are two
 * different fields.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13301;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
const accounts = [{ id: 1, balance: 184302.55, notes: 'FLAG{param_bypass_easy_ok}' }];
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

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🏦 AccountPortal — Parameter-Based Bypass (Easy)</h1>
    <p>GET /api/accounts/:id — register to get your own account id.</p>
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

app.get('/api/accounts/:id', auth, (req, res) => {
  const paramId = Number(req.params.id);
  if (paramId !== req.userId) return res.status(403).json({ error: 'forbidden' });

  // 🚨 VULNERABLE — a `?id=` override, meant for internal debugging,
  // takes priority over the value that was just checked above.
  const targetId = req.query.id !== undefined ? Number(req.query.id) : paramId;
  const account = accounts.find((a) => a.id === targetId);
  if (!account) return res.status(404).json({ error: 'not found' });
  res.json(account);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[AccountPortal] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[AccountPortal] Visit http://localhost:' + PORT + ' to begin.\n');
});
