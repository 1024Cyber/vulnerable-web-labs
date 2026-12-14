/**
 * web-labs :: 05-idor :: Indirect Reference Bypass — Easy
 *
 * DocVault "fixed" IDOR by replacing raw numeric ids with opaque
 * reference tokens in the URL. The token is just base64(id) — trivially
 * decodable (and encodable) by anyone, and there's still no ownership
 * check on top of it.
 *
 * 🚨 VULNERABLE: the "secure" token is reversible with zero effort, and
 * even if it weren't, nothing checks who owns the referenced document.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13101;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
let nextUserId = 2;
const tokens = {};

const documents = [
  { id: 1, ownerId: 1, title: 'Tax Return 2025', content: 'FLAG{indirect_ref_easy_ok}' },
];

function toRef(id) {
  return Buffer.from(String(id)).toString('base64');
}
function fromRef(ref) {
  try {
    return Number(Buffer.from(ref, 'base64').toString('utf8'));
  } catch {
    return NaN;
  }
}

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
  const myRef = toRef(1);
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>📁 DocVault — Indirect Reference Bypass (Easy)</h1>
    <p>Documents are now referenced by an opaque token instead of a raw id:
    GET /api/documents/ref/:ref</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  if (users.some((u) => u.username === username)) return res.status(409).json({ error: 'username taken' });
  const id = nextUserId++;
  users.push({ id, username, password });
  res.json({ status: 'registered', id, yourDocumentRef: toRef(id) });
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = users.find((u) => u.username === username && u.password === password);
  if (!user) return res.status(401).json({ error: 'invalid credentials' });
  const token = crypto.randomBytes(16).toString('hex');
  tokens[token] = user.id;
  res.json({ status: 'ok', token, userId: user.id });
});

// 🚨 VULNERABLE — ref is just base64(id); zero ownership check on top.
app.get('/api/documents/ref/:ref', auth, (req, res) => {
  const id = fromRef(req.params.ref);
  const doc = documents.find((d) => d.id === id);
  if (!doc) return res.status(404).json({ error: 'not found' });
  res.json(doc);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DocVault] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[DocVault] Visit http://localhost:' + PORT + ' to begin.\n');
});
