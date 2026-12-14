/**
 * web-labs :: 05-idor :: Basic IDOR — Hard
 *
 * DocVault's ownership check now looks solid: document ids are
 * human-friendly strings like "DOC-1001", and an ownership Map keyed by
 * the exact id string enforces who can read what. The bug isn't in the
 * check's LOGIC — it's a normalization mismatch between the check and
 * the lookup it's supposed to be guarding.
 *
 * 🚨 VULNERABLE: the ownership Map is keyed by the EXACT-CASE id string,
 * but the document lookup underneath it is case-insensitive. Request
 * the same id in different case and the ownership check (which only
 * fires when it finds an exact-case entry) is silently skipped, while
 * the data layer still resolves and returns the document.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13003;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
let nextUserId = 2;
const tokens = {};

const documents = [
  { id: 'DOC-1001', ownerId: 1, title: 'Passport Scan', content: 'FLAG{basic_idor_hard_ok}' },
];

// ownership Map, keyed by the EXACT-CASE id string as it was created
const ownershipMap = new Map();
for (const d of documents) ownershipMap.set(d.id, d.ownerId);

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const userId = token && tokens[token];
  if (!userId) return res.status(401).json({ error: 'missing or invalid token' });
  req.userId = userId;
  next();
}

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>📁 DocVault — Basic IDOR (Hard)</h1>
    <p>Document ids are now strings like <code>DOC-1001</code>. GET /api/documents/:id.</p>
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

// 🚨 VULNERABLE — `ownershipMap.has(id)` only finds an exact-case key.
// A differently-cased id makes `has()` return false, so the ownership
// check is skipped entirely (treated as "nothing to enforce"), while the
// find() below resolves the document anyway via case-insensitive match.
app.get('/api/documents/:id', auth, (req, res) => {
  const id = req.params.id;
  if (ownershipMap.has(id) && ownershipMap.get(id) !== req.userId) {
    return res.status(403).json({ error: 'you do not own this document' });
  }
  const doc = documents.find((d) => d.id.toLowerCase() === id.toLowerCase());
  if (!doc) return res.status(404).json({ error: 'not found' });
  res.json(doc);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DocVault] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[DocVault] Visit http://localhost:' + PORT + ' to begin.\n');
});
