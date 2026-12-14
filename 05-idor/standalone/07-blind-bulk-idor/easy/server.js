/**
 * web-labs :: 05-idor :: Blind / Bulk IDOR — Easy
 *
 * DocVault added a bulk-export feature: send a list of document ids,
 * get all their contents back in one response. Convenient for
 * legitimate users backing up their own files. Convenient for everyone
 * else too — nothing filters the list by who actually owns each id.
 *
 * 🚨 VULNERABLE: POST /api/documents/export returns every requested id's
 * full content with zero per-id ownership check.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13601;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
const documents = [{ id: 1, ownerId: 1, title: 'Severance Agreement', content: 'FLAG{blind_bulk_idor_easy_ok}' }];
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
    <h1>📁 DocVault — Blind/Bulk IDOR (Easy)</h1>
    <p>POST /api/documents/export {ids:[...]} — bulk-fetch several documents at once.</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  if (users.some((u) => u.username === username)) return res.status(409).json({ error: 'username taken' });
  const id = nextUserId++;
  users.push({ id, username, password });
  documents.push({ id, ownerId: id, title: 'My Notes', content: '(nothing interesting here)' });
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

// 🚨 VULNERABLE — returns full content for every id you ask for, no
// ownership filter.
app.post('/api/documents/export', auth, (req, res) => {
  const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids.map(Number) : [];
  const result = ids.map((id) => documents.find((d) => d.id === id)).filter(Boolean);
  res.json({ documents: result });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DocVault] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[DocVault] Visit http://localhost:' + PORT + ' to begin.\n');
});
