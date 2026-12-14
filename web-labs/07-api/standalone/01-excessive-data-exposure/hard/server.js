/**
 * web-labs :: 07-api :: Excessive Data Exposure — Hard
 *
 * Both the profile and export endpoints now go through the same
 * `sanitizeUser()` allowlist helper — genuinely fixed, consistently
 * applied. A newer "search users" endpoint, built by someone who
 * didn't know that helper existed, serializes results its own way.
 *
 * 🚨 VULNERABLE: GET /api/users/search returns raw objects via a
 * different code path that never calls `sanitizeUser()`.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 15003;
const HOST = process.env.HOST || '0.0.0.0';

const users = [{
  id: 1,
  username: 'victim',
  email: 'victim@corp.example',
  passwordHash: crypto.randomBytes(16).toString('hex'),
  ssn: 'FLAG{excessive_data_exposure_hard_ok}',
  internalNotes: 'VIP client — approved for $50k credit line without further review.',
}];
let nextUserId = 2;
const tokens = {};

function sanitizeUser(user) {
  return { id: user.id, username: user.username, email: user.email };
}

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
    <h1>👤 UserDirectory — Excessive Data Exposure (Hard)</h1>
    <p>GET /api/users/:id, GET /api/users/:id/export (both fixed), GET /api/users/search?q=&lt;term&gt;</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  const id = nextUserId++;
  users.push({ id, username, email: `${username}@corp.example`, passwordHash: crypto.randomBytes(16).toString('hex'), ssn: 'N/A', internalNotes: '' });
  res.json({ status: 'registered', id });
});

app.post('/login', (req, res) => {
  const { username } = req.body || {};
  const user = users.find((u) => u.username === username);
  if (!user) return res.status(401).json({ error: 'invalid credentials' });
  const token = crypto.randomBytes(16).toString('hex');
  tokens[token] = user.id;
  res.json({ status: 'ok', token, userId: user.id });
});

// 🚨 VULNERABLE — a newer endpoint that never learned about
// sanitizeUser(); serializes the raw matched objects directly.
// (Registered before the /:id route below — otherwise Express would
// match "search" as an :id value first.)
app.get('/api/users/search', auth, (req, res) => {
  const q = String(req.query.q || '').toLowerCase();
  const matches = users.filter((u) => u.username.toLowerCase().includes(q));
  res.json({ results: matches });
});

// ✅ FIXED — both go through the same allowlist helper.
app.get('/api/users/:id', auth, (req, res) => {
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json(sanitizeUser(user));
});
app.get('/api/users/:id/export', auth, (req, res) => {
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json(sanitizeUser(user));
});

app.listen(PORT, HOST, () => {
  console.log(`\n[UserDirectory] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[UserDirectory] Visit http://localhost:' + PORT + ' to begin.\n');
});
