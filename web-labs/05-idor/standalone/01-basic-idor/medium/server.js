/**
 * web-labs :: 05-idor :: Basic IDOR — Medium
 *
 * DocVault added an ownership check — but it validates an `ownerId`
 * value the CLIENT supplies (query string) instead of checking the
 * document's real owner against the authenticated session.
 *
 * 🚨 VULNERABLE: `req.query.ownerId === doc.ownerId` is trivially
 * spoofable — it's not derived from the session at all.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13002;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
let nextUserId = 2;
const tokens = {};

const documents = [
  { id: 1, ownerId: 1, title: 'Passport Scan', content: 'FLAG{basic_idor_medium_ok}' },
];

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
    <h1>📁 DocVault — Basic IDOR (Medium)</h1>
    <p>GET /api/documents/:id?ownerId=&lt;n&gt; — the request must claim an owner id. We check it.</p>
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

// 🚨 VULNERABLE — "ownership check" compares the document's owner against
// a client-supplied `ownerId` query param, never against the real,
// server-known session user (req.userId is fetched but never used here).
app.get('/api/documents/:id', auth, (req, res) => {
  const doc = documents.find((d) => d.id === Number(req.params.id));
  if (!doc) return res.status(404).json({ error: 'not found' });
  const claimedOwnerId = Number(req.query.ownerId);
  if (doc.ownerId !== claimedOwnerId) {
    return res.status(403).json({ error: 'you do not own this document' });
  }
  res.json(doc);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DocVault] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[DocVault] Visit http://localhost:' + PORT + ' to begin.\n');
});
