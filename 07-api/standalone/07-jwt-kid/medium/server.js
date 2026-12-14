/**
 * web-labs :: 07-api :: JWT "kid" Header Injection — Medium
 *
 * TokenService now genuinely rejects a token whose `kid` doesn't
 * resolve to a real key — no more empty-secret fallback. Keys are
 * loaded from files on disk, and `kid` is concatenated directly into
 * the file path with no sanitization at all.
 *
 * 🚨 VULNERABLE: a `kid` containing `../` escapes the intended keys/
 * directory and can point at ANY file on disk — including one an
 * attacker can also read themselves, letting them sign a token with
 * the exact same bytes the server will verify against.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 15602;
const HOST = process.env.HOST || '0.0.0.0';

const KEYS_DIR = path.join(__dirname, 'keys');
fs.mkdirSync(KEYS_DIR, { recursive: true });
fs.writeFileSync(path.join(KEYS_DIR, 'prod'), crypto.randomBytes(24).toString('hex'));
// A file OUTSIDE the keys/ directory, with fixed, publicly-known content.
fs.writeFileSync(path.join(__dirname, 'public-readme.txt'), 'This is a public readme file.');

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  return Buffer.from(str, 'base64');
}
function signJWT(payload, secret, extraHeader) {
  const header = Object.assign({ alg: 'HS256', typ: 'JWT' }, extraHeader);
  const h = b64url(JSON.stringify(header));
  const p = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(h + '.' + p).digest();
  return h + '.' + p + '.' + b64url(sig);
}
// 🚨 VULNERABLE — `kid` concatenated directly into a file path, no
// sanitization, no check that the resolved path stays inside KEYS_DIR.
function verifyJWT(token) {
  const parts = String(token).split('.');
  if (parts.length !== 3) throw new Error('malformed token');
  const [h, p, s] = parts;
  const header = JSON.parse(b64urlDecode(h));
  let key;
  try {
    key = fs.readFileSync(path.join(KEYS_DIR, header.kid), 'utf8');
  } catch (e) {
    throw new Error('unknown key id');
  }
  const expectedSig = b64url(crypto.createHmac('sha256', key).update(h + '.' + p).digest());
  if (expectedSig !== s) throw new Error('bad signature');
  return JSON.parse(b64urlDecode(p));
}

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🔑 TokenService — JWT kid Injection (Medium)</h1>
    <p>POST /api/login {"username":"user"} → token. GET /api/admin.</p>
    <p>GET /public-readme.txt — an ordinary public static file.</p>
  </body></html>`);
});

// An ordinary, intentionally-public static file — not a secret, but
// its exact, known content is what makes it dangerous as a signing key.
app.get('/public-readme.txt', (req, res) => {
  res.type('text').sendFile(path.join(__dirname, 'public-readme.txt'));
});

app.post('/api/login', (req, res) => {
  const username = String((req.body && req.body.username) || 'guest');
  const key = fs.readFileSync(path.join(KEYS_DIR, 'prod'), 'utf8');
  const token = signJWT({ username, role: 'user' }, key, { kid: 'prod' });
  res.json({ token });
});

app.get('/api/admin', (req, res) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  let payload;
  try {
    payload = verifyJWT(token);
  } catch (e) {
    return res.status(401).json({ error: 'invalid token: ' + e.message });
  }
  if (payload.role !== 'admin') return res.status(403).json({ error: 'admin role required' });
  res.json({ flag: 'FLAG{jwt_kid_medium_ok}' });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[TokenService] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[TokenService] Visit http://localhost:' + PORT + ' to begin.\n');
});
