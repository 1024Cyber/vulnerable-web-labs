/**
 * web-labs :: 07-api :: Mass Assignment — Medium
 *
 * AccountService now strips `role` out of the update body before
 * applying it — the easy tier's exact trick is blocked. There's a
 * second field that grants the exact same privilege under a different
 * name, and the denylist only knows about one of them.
 *
 * 🚨 VULNERABLE: `isAdmin` is never stripped, and the admin check
 * honors it independently of `role`.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 15102;
const HOST = process.env.HOST || '0.0.0.0';

const users = [{ id: 1, username: 'victim', role: 'admin', isAdmin: true }];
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
    <h1>⚙️ AccountService — Mass Assignment (Medium)</h1>
    <p>PUT /api/users/:id {...} — "role" is stripped from the body now.</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  const id = nextUserId++;
  users.push({ id, username, role: 'user', isAdmin: false });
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

// 🚨 VULNERABLE — strips `role` specifically; `isAdmin` sails right through.
app.put('/api/users/:id', auth, (req, res) => {
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ error: 'not found' });
  if (user.id !== req.userId) return res.status(403).json({ error: 'forbidden' });
  const update = { ...(req.body || {}) };
  delete update.role;
  Object.assign(user, update);
  res.json(user);
});

app.get('/api/admin/flag', auth, (req, res) => {
  const me = users.find((u) => u.id === req.userId);
  if (!me || !(me.role === 'admin' || me.isAdmin === true)) return res.status(403).json({ error: 'admin only' });
  res.json({ flag: 'FLAG{mass_assignment_medium_ok}' });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[AccountService] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[AccountService] Visit http://localhost:' + PORT + ' to begin.\n');
});
