/**
 * web-labs :: 05-idor :: Method/Verb Bypass — Easy
 *
 * DocVault checks ownership on GET. Nobody copied that check to DELETE
 * on the exact same path.
 *
 * 🚨 VULNERABLE: DELETE /api/documents/:id has zero ownership check —
 * and echoes back what it deleted.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13401;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
let documents = [{ id: 1, ownerId: 1, title: 'Will & Testament', content: 'FLAG{method_verb_bypass_easy_ok}' }];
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
    <h1>📁 DocVault — Method/Verb Bypass (Easy)</h1>
    <p>GET /api/documents/:id (checked) and DELETE /api/documents/:id (same path).</p>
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

// ✅ checked
app.get('/api/documents/:id', auth, (req, res) => {
  const doc = documents.find((d) => d.id === Number(req.params.id));
  if (!doc) return res.status(404).json({ error: 'not found' });
  if (doc.ownerId !== req.userId) return res.status(403).json({ error: 'forbidden' });
  res.json(doc);
});

// 🚨 VULNERABLE — same resource, same path shape, no ownership check.
app.delete('/api/documents/:id', auth, (req, res) => {
  const idx = documents.findIndex((d) => d.id === Number(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'not found' });
  const deleted = documents.splice(idx, 1)[0];
  res.json({ status: 'deleted', deleted });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DocVault] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[DocVault] Visit http://localhost:' + PORT + ' to begin.\n');
});
