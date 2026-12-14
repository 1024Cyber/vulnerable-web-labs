/**
 * web-labs :: 05-idor :: Indirect Reference Bypass — Hard
 *
 * DocVault redesigned document access as capability links: the ref
 * token IS the authorization — if you can produce a valid one, you're
 * allowed to read whatever it decodes to. No separate ownership lookup
 * needed... as long as the token is actually unforgeable.
 *
 * It isn't. Every ref is the document id XORed against the SAME static
 * key, every time, for every user. Register your own account and the
 * server hands you your own (id, ref) pair — a known plaintext/
 * ciphertext pair. XOR them together and you've recovered the key. Once
 * you have the key, you can forge a ref for ANY id, including id 1.
 *
 * 🚨 VULNERABLE: a single, reused, static XOR key across every token —
 * one known pair is enough to break it for every other id.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13103;
const HOST = process.env.HOST || '0.0.0.0';

const XOR_KEY = 'LAB!'; // 🚨 same key for every token, ever

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
let nextUserId = 2;
const tokens = {};

const documents = [
  { id: 1, ownerId: 1, title: 'Tax Return 2025', content: 'FLAG{indirect_ref_hard_ok}' },
];

function toRef(id) {
  const plain = String(id).padStart(4, '0');
  let out = '';
  for (let i = 0; i < plain.length; i++) {
    const c = plain.charCodeAt(i) ^ XOR_KEY.charCodeAt(i % XOR_KEY.length);
    out += c.toString(16).padStart(2, '0');
  }
  return out;
}
function fromRef(ref) {
  if (!/^[0-9a-f]+$/i.test(ref || '') || ref.length % 2 !== 0) return NaN;
  let plain = '';
  for (let i = 0; i < ref.length; i += 2) {
    const byte = parseInt(ref.substr(i, 2), 16);
    const idx = (i / 2) % XOR_KEY.length;
    plain += String.fromCharCode(byte ^ XOR_KEY.charCodeAt(idx));
  }
  const n = Number(plain);
  return Number.isInteger(n) ? n : NaN;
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
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>📁 DocVault — Indirect Reference Bypass (Hard)</h1>
    <p>Documents are now capability links: GET /api/documents/ref/:ref. Holding a
    valid ref IS the authorization — register to see your own.</p>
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

// 🚨 VULNERABLE — the ref decodes to an id and that id is looked up
// directly; "holding a valid-looking ref" is the entire access check.
app.get('/api/documents/ref/:ref', auth, (req, res) => {
  const id = fromRef(req.params.ref);
  const doc = documents.find((d) => d.id === id);
  if (!doc) return res.status(404).json({ error: 'not found' });
  res.json(doc);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DocVault] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[DocVault] Visit http://localhost:' + PORT + ' to begin.\n');
});
