/**
 * web-labs :: 05-idor :: Method/Verb Bypass — Medium
 *
 * GET and DELETE both check ownership correctly now. PATCH — added
 * later so users could rename their own documents — checks that the
 * document exists, but never that it belongs to you.
 *
 * 🚨 VULNERABLE: PATCH /api/documents/:id has no ownership check, and
 * echoes back the full (now-renamed) document.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13402;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
let documents = [{ id: 1, ownerId: 1, title: 'Will & Testament', content: 'FLAG{method_verb_bypass_medium_ok}' }];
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
    <h1>📁 DocVault — Method/Verb Bypass (Medium)</h1>
    <p>GET/DELETE (checked) and PATCH /api/documents/:id {title} (rename).</p>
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

app.get('/api/documents/:id', auth, (req, res) => {
  const doc = documents.find((d) => d.id === Number(req.params.id));
  if (!doc) return res.status(404).json({ error: 'not found' });
  if (doc.ownerId !== req.userId) return res.status(403).json({ error: 'forbidden' });
  res.json(doc);
});

app.delete('/api/documents/:id', auth, (req, res) => {
  const doc = documents.find((d) => d.id === Number(req.params.id));
  if (!doc) return res.status(404).json({ error: 'not found' });
  if (doc.ownerId !== req.userId) return res.status(403).json({ error: 'forbidden' });
  documents = documents.filter((d) => d.id !== doc.id);
  res.json({ status: 'deleted' });
});

// 🚨 VULNERABLE — checks existence, never ownership.
app.patch('/api/documents/:id', auth, (req, res) => {
  const doc = documents.find((d) => d.id === Number(req.params.id));
  if (!doc) return res.status(404).json({ error: 'not found' });
  if (req.body && req.body.title) doc.title = String(req.body.title);
  res.json(doc);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DocVault] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[DocVault] Visit http://localhost:' + PORT + ' to begin.\n');
});
