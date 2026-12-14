/**
 * web-labs :: 05-idor :: Method/Verb Bypass — Hard
 *
 * DocVault refactored GET and DELETE onto a shared sub-router with a
 * single ownership-checking middleware mounted via `router.use(...)` —
 * clean, DRY, no copy-paste risk between them. PUT support was bolted
 * on earlier, directly on the main app, before that router was ever
 * introduced — and Express matches routes in REGISTRATION order, so
 * the earlier, unprotected PUT route shadows the router entirely for
 * that method.
 *
 * 🚨 VULNERABLE: PUT /api/documents/:id is registered on `app` directly,
 * ahead of the `/api/documents` router mount — it never reaches the
 * router's ownership middleware at all.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13403;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
let documents = [{ id: 1, ownerId: 1, title: 'Will & Testament', content: 'FLAG{method_verb_bypass_hard_ok}' }];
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
    <h1>📁 DocVault — Method/Verb Bypass (Hard)</h1>
    <p>GET/DELETE/PUT all on /api/documents/:id.</p>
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

// 🚨 VULNERABLE — registered on `app` directly, BEFORE the router below
// is mounted. Express matches in registration order, so a PUT request
// is fully handled here and never reaches the router's middleware.
app.put('/api/documents/:id', auth, (req, res) => {
  const doc = documents.find((d) => d.id === Number(req.params.id));
  if (!doc) return res.status(404).json({ error: 'not found' });
  if (req.body && req.body.title) doc.title = String(req.body.title);
  if (req.body && req.body.content) doc.content = String(req.body.content);
  res.json(doc);
});

// ✅ GET and DELETE share one ownership-checking middleware — no
// copy-paste risk between them.
const docRouter = express.Router();
function checkOwnership(req, res, next) {
  const doc = documents.find((d) => d.id === Number(req.params.id));
  if (!doc) return res.status(404).json({ error: 'not found' });
  if (doc.ownerId !== req.userId) return res.status(403).json({ error: 'forbidden' });
  req.doc = doc;
  next();
}
docRouter.use('/:id', checkOwnership);
docRouter.get('/:id', (req, res) => res.json(req.doc));
docRouter.delete('/:id', (req, res) => {
  documents = documents.filter((d) => d.id !== req.doc.id);
  res.json({ status: 'deleted' });
});
app.use('/api/documents', auth, docRouter);

app.listen(PORT, HOST, () => {
  console.log(`\n[DocVault] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[DocVault] Visit http://localhost:' + PORT + ' to begin.\n');
});
