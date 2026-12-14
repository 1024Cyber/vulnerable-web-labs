/**
 * web-labs :: 07-api :: Mass Assignment — Hard
 *
 * AccountService now blocks both `role` and `isAdmin` — every
 * privileged field name anyone could think to try, stripped from the
 * body before it's applied. The field-copying logic underneath,
 * though, matches incoming keys against the known schema
 * CASE-INSENSITIVELY (a realistic ORM-style convenience), while the
 * denylist only checks for an exact lowercase match.
 *
 * 🚨 VULNERABLE: `"Role"` (capital R) isn't in the denylist's exact-match
 * check, but it still resolves to the real `role` field when applied.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 15103;
const HOST = process.env.HOST || '0.0.0.0';

const SCHEMA_FIELDS = ['username', 'bio', 'role', 'isAdmin'];
const users = [{ id: 1, username: 'victim', bio: '', role: 'admin', isAdmin: true }];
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
    <h1>⚙️ AccountService — Mass Assignment (Hard)</h1>
    <p>PUT /api/users/:id {...} — "role" and "isAdmin" are both blocked now.</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  const id = nextUserId++;
  users.push({ id, username, bio: '', role: 'user', isAdmin: false });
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

// 🚨 VULNERABLE — denylist is an exact-case string match; the actual
// field-copy loop resolves incoming keys to the schema case-insensitively.
app.put('/api/users/:id', auth, (req, res) => {
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ error: 'not found' });
  if (user.id !== req.userId) return res.status(403).json({ error: 'forbidden' });

  const blocked = ['role', 'isAdmin'];
  const body = req.body || {};
  for (const [key, value] of Object.entries(body)) {
    if (blocked.includes(key)) continue; // 🚨 exact-case only
    const schemaField = SCHEMA_FIELDS.find((f) => f.toLowerCase() === key.toLowerCase());
    if (schemaField) user[schemaField] = value;
  }
  res.json(user);
});

app.get('/api/admin/flag', auth, (req, res) => {
  const me = users.find((u) => u.id === req.userId);
  if (!me || !(me.role === 'admin' || me.isAdmin === true)) return res.status(403).json({ error: 'admin only' });
  res.json({ flag: 'FLAG{mass_assignment_hard_ok}' });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[AccountService] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[AccountService] Visit http://localhost:' + PORT + ' to begin.\n');
});
