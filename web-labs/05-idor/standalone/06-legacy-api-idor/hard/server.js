/**
 * web-labs :: 05-idor :: Legacy API IDOR — Hard
 *
 * v1 is now a pure redirect shim: it 307s every request straight to
 * v2, preserving the method, and sets a header so v2 knows the request
 * already passed through v1 ("no need to re-check, this is an internal
 * redirect"). v2's ownership check was written to trust that header —
 * but nothing stops an attacker from sending it directly, without ever
 * touching v1.
 *
 * 🚨 VULNERABLE: v2 treats `X-Legacy-Override: true` as proof a request
 * came from its own trusted v1 shim. It's just a header. Anyone can
 * set it.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13503;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
const tasks = [{ id: 1, ownerId: 1, title: 'Layoff Plan Draft', content: 'FLAG{legacy_api_idor_hard_ok}' }];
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
    <h1>🗂️ ProjectHub — Legacy API IDOR (Hard)</h1>
    <p>v1 is a deprecated redirect shim to v2. GET /api/v1/tasks/:id, GET /api/v2/tasks/:id</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  if (users.some((u) => u.username === username)) return res.status(409).json({ error: 'username taken' });
  const id = nextUserId++;
  users.push({ id, username, password });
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

// v1 — deprecated redirect shim. Marks requests as "already vetted" so
// v2 doesn't have to repeat whatever v1 used to do. (It never did much.)
app.get('/api/v1/tasks/:id', auth, (req, res) => {
  res.set('X-Legacy-Override', 'true');
  res.redirect(307, `/api/v2/tasks/${req.params.id}`);
});

// 🚨 VULNERABLE — trusts a header the CLIENT controls as proof the
// request is a legitimate internal redirect from v1.
app.get('/api/v2/tasks/:id', auth, (req, res) => {
  const task = tasks.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: 'not found' });
  const trustedInternalRedirect = req.headers['x-legacy-override'] === 'true';
  if (!trustedInternalRedirect && task.ownerId !== req.userId) {
    return res.status(403).json({ error: 'forbidden' });
  }
  res.json(task);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ProjectHub] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[ProjectHub] Visit http://localhost:' + PORT + ' to begin.\n');
});
