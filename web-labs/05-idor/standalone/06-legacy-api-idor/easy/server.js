/**
 * web-labs :: 05-idor :: Legacy API IDOR — Easy
 *
 * ProjectHub migrated its task API to v2, which checks ownership
 * properly. The old v1 API is still mounted "for backwards
 * compatibility" — and it doesn't even require login, let alone check
 * ownership.
 *
 * 🚨 VULNERABLE: GET /api/v1/tasks/:id requires no authentication and
 * has zero ownership check.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13501;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
const tasks = [{ id: 1, ownerId: 1, title: 'Layoff Plan Draft', content: 'FLAG{legacy_api_idor_easy_ok}' }];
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
    <h1>🗂️ ProjectHub — Legacy API IDOR (Easy)</h1>
    <p>Current: GET /api/v2/tasks/:id. Legacy (deprecated, still live): GET /api/v1/tasks/:id</p>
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

// ✅ current — checked
app.get('/api/v2/tasks/:id', auth, (req, res) => {
  const task = tasks.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: 'not found' });
  if (task.ownerId !== req.userId) return res.status(403).json({ error: 'forbidden' });
  res.json(task);
});

// 🚨 VULNERABLE — legacy, no auth requirement at all, no ownership check.
app.get('/api/v1/tasks/:id', (req, res) => {
  const task = tasks.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: 'not found' });
  res.json(task);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ProjectHub] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[ProjectHub] Visit http://localhost:' + PORT + ' to begin.\n');
});
