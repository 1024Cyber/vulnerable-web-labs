/**
 * web-labs :: 07-api :: Excessive Data Exposure — Medium
 *
 * The main profile endpoint now returns only id/username/email. A
 * "download my data" export feature, built separately, still sends
 * the raw internal record.
 *
 * 🚨 VULNERABLE: GET /api/users/:id/export returns everything the
 * fixed endpoint no longer does.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 15002;
const HOST = process.env.HOST || '0.0.0.0';

const users = [{
  id: 1,
  username: 'victim',
  email: 'victim@corp.example',
  passwordHash: crypto.randomBytes(16).toString('hex'),
  ssn: 'FLAG{excessive_data_exposure_medium_ok}',
  internalNotes: 'VIP client — approved for $50k credit line without further review.',
}];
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
    <h1>👤 UserDirectory — Excessive Data Exposure (Medium)</h1>
    <p>GET /api/users/:id (filtered now) and GET /api/users/:id/export</p>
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

// ✅ FIXED — returns an allowlisted, safe subset.
app.get('/api/users/:id', auth, (req, res) => {
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json({ id: user.id, username: user.username, email: user.email });
});

// 🚨 VULNERABLE — same raw-object exposure, different endpoint.
app.get('/api/users/:id/export', auth, (req, res) => {
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json(user);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[UserDirectory] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[UserDirectory] Visit http://localhost:' + PORT + ' to begin.\n');
});
