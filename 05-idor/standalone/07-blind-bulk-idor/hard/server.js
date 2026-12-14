/**
 * web-labs :: 05-idor :: Blind / Bulk IDOR — Hard
 *
 * Both the content and the metadata leaks from the earlier tiers are
 * fixed here: nothing about a document you don't own ever appears in
 * the response body. The export endpoint still does one piece of
 * internal bookkeeping — computing an integrity checksum — for every
 * id that corresponds to a REAL document, before it decides whether
 * you're allowed to see it. Ids that don't exist at all skip that work
 * and return instantly.
 *
 * 🚨 VULNERABLE: response time for "exists, but not yours" is
 * measurably slower than for "doesn't exist" — a pure timing side
 * channel that confirms which ids are real documents, even though no
 * content or metadata about them is ever returned.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13603;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
const documents = [{ id: 1, ownerId: 1, title: 'Severance Agreement', content: 'FLAG{blind_bulk_idor_hard_ok}' }];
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

// 🚨 Internal integrity-checksum bookkeeping — real work, done for every
// EXISTING document regardless of who's asking, before the ownership
// filter below ever runs. Non-existent ids skip straight past it.
function computeIntegrityChecksum(doc) {
  let h = crypto.createHash('sha256');
  for (let i = 0; i < 300000; i++) h.update(doc.content);
  return h.digest('hex');
}

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>📁 DocVault — Blind/Bulk IDOR (Hard)</h1>
    <p>POST /api/documents/export {ids:[...]} — fully filtered now. Or is it?</p>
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

app.post('/api/documents/export', auth, (req, res) => {
  const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids.map(Number) : [];
  const result = [];
  for (const id of ids) {
    const doc = documents.find((d) => d.id === id);
    if (!doc) continue; // fast path — nothing to do for an id that doesn't exist
    computeIntegrityChecksum(doc); // 🚨 slow path — runs for ANY existing doc, before ownership is checked
    if (doc.ownerId === req.userId) result.push(doc);
  }
  // Both `result` here and the response are correctly filtered — no
  // content or metadata about an unowned document ever appears below.
  res.json({ documents: result });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DocVault] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[DocVault] Visit http://localhost:' + PORT + ' to begin.\n');
});
