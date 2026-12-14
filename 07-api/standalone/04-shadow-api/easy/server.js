/**
 * web-labs :: 07-api :: Shadow / Legacy API (Improper Inventory Management) — Easy
 *
 * InventorySystem's current API requires authentication everywhere.
 * A debug endpoint left over from development — never documented,
 * never removed, not linked from anywhere a normal user would find —
 * is still mounted and wide open.
 *
 * 🚨 VULNERABLE: GET /api/debug/users requires no authentication at all.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 15301;
const HOST = process.env.HOST || '0.0.0.0';

const users = [
  { id: 1, username: 'victim', email: 'victim@corp.example', internalNotes: 'FLAG{shadow_api_easy_ok}' },
];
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
    <h1>📦 InventorySystem — Shadow API (Easy)</h1>
    <p>GET /api/v2/users/:id — the only documented, current endpoint.</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  const id = nextUserId++;
  users.push({ id, username, email: `${username}@corp.example`, internalNotes: '' });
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

// ✅ the current, documented, properly-authenticated endpoint
app.get('/api/v2/users/:id', auth, (req, res) => {
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json({ id: user.id, username: user.username, email: user.email });
});

// 🚨 VULNERABLE — a leftover development debug endpoint, never
// documented, never removed, no authentication at all.
app.get('/api/debug/users', (req, res) => {
  res.json({ users });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[InventorySystem] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[InventorySystem] Visit http://localhost:' + PORT + ' to begin.\n');
});
