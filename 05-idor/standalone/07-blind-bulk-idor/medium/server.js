/**
 * web-labs :: 05-idor :: Blind / Bulk IDOR — Medium
 *
 * The bulk export now correctly filters `documents` by ownership. A
 * second field in the SAME response — `metadata`, added later for an
 * export audit trail ("what did the client ask for, even if denied")
 * — was never filtered the same way.
 *
 * 🚨 VULNERABLE: `metadata` includes title and owner email for every
 * requested id, whether you own it or not. No file content leaks, but
 * plenty does.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13602;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
const documents = [{
  id: 1,
  ownerId: 1,
  ownerEmail: 'victim@corp.example',
  title: 'FLAG{blind_bulk_idor_medium_ok}',
  content: '(full content withheld — you do not own this document)',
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
    <h1>📁 DocVault — Blind/Bulk IDOR (Medium)</h1>
    <p>POST /api/documents/export {ids:[...]} — content is filtered by ownership now.</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  if (users.some((u) => u.username === username)) return res.status(409).json({ error: 'username taken' });
  const id = nextUserId++;
  users.push({ id, username, password });
  documents.push({ id, ownerId: id, ownerEmail: `${username}@corp.example`, title: 'My Notes', content: '(nothing interesting here)' });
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

app.post('/api/documents/export', auth, (req, res) => {
  const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids.map(Number) : [];

  // ✅ filtered by ownership
  const owned = ids
    .map((id) => documents.find((d) => d.id === id))
    .filter((d) => d && d.ownerId === req.userId);

  // 🚨 VULNERABLE — added later for an "export audit log" feature;
  // includes title + owner email for every id regardless of ownership.
  const metadata = ids.map((id) => {
    const d = documents.find((x) => x.id === id);
    return d ? { id: d.id, title: d.title, ownerEmail: d.ownerEmail } : { id, title: null, ownerEmail: null };
  });

  res.json({ documents: owned, metadata });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DocVault] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[DocVault] Visit http://localhost:' + PORT + ' to begin.\n');
});
