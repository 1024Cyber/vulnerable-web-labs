/**
 * web-labs :: 07-api :: Broken Function Level Authorization (BFLA) — Easy
 *
 * AdminPanel's "ban user" function is only ever SHOWN to admins in the
 * UI — but the API endpoint behind it doesn't check who's calling it,
 * only that someone is logged in at all.
 *
 * 🚨 VULNERABLE: POST /api/admin/users/:id/ban has no role check
 * whatsoever.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 15201;
const HOST = process.env.HOST || '0.0.0.0';

const users = [
  { id: 1, username: 'victim', role: 'user', banned: false },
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
  req.user = users.find((u) => u.id === userId);
  next();
}

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🛠️ AdminPanel — BFLA (Easy)</h1>
    <p>POST /api/admin/users/:id/ban — admin-only... in the UI, at least.</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  const id = nextUserId++;
  users.push({ id, username, role: 'user', banned: false });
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

// 🚨 VULNERABLE — no role check at all; only `auth` (logged in as
// SOMEONE) is required.
app.post('/api/admin/users/:id/ban', auth, (req, res) => {
  const target = users.find((u) => u.id === Number(req.params.id));
  if (!target) return res.status(404).json({ error: 'not found' });
  target.banned = true;
  res.json({ status: 'banned', user: target });
});

app.get('/api/admin/flag', auth, (req, res) => {
  const victim = users.find((u) => u.id === 1);
  if (!victim.banned) return res.status(400).json({ error: 'victim has not been banned yet' });
  res.json({ flag: 'FLAG{bfla_easy_ok}' });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[AdminPanel] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[AdminPanel] Visit http://localhost:' + PORT + ' to begin.\n');
});
