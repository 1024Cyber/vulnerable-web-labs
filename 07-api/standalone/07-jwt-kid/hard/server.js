/**
 * web-labs :: 07-api :: JWT "kid" Header Injection — Hard
 *
 * `kid` is sanitized now — only letters, digits, hyphens, and
 * underscores are allowed, genuinely closing the path-traversal trick.
 * But when a `kid` doesn't match any real key file, the error-handling
 * path doesn't reject the token — it falls back to a hardcoded default
 * signing key, left in from early development and never removed.
 *
 * 🚨 VULNERABLE: any `kid` that doesn't resolve to a real file silently
 * uses a fixed, guessable fallback secret instead of failing closed.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 15603;
const HOST = process.env.HOST || '0.0.0.0';

const KEYS_DIR = path.join(__dirname, 'keys');
fs.mkdirSync(KEYS_DIR, { recursive: true });
fs.writeFileSync(path.join(KEYS_DIR, 'prod'), crypto.randomBytes(24).toString('hex'));

const DEFAULT_FALLBACK_KEY = 'dev-fallback-signing-key-v1'; // 🚨 left in from early development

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
function verifyJWT(token) {
  const parts = String(token).split('.');
  if (parts.length !== 3) throw new Error('malformed token');
  const [h, p, s] = parts;
  const header = JSON.parse(b64urlDecode(h));

  // ✅ FIXED — genuinely closes the path-traversal trick.
  if (!/^[a-zA-Z0-9_-]+$/.test(header.kid || '')) {
    throw new Error('invalid key id format');
  }

  let key;
  try {
    key = fs.readFileSync(path.join(KEYS_DIR, header.kid), 'utf8');
  } catch (e) {
    // 🚨 VULNERABLE — doesn't reject; falls back to a hardcoded default.
    key = DEFAULT_FALLBACK_KEY;
  }

  const expectedSig = b64url(crypto.createHmac('sha256', key).update(h + '.' + p).digest());
  if (expectedSig !== s) throw new Error('bad signature');
  return JSON.parse(b64urlDecode(p));
}

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🔑 TokenService — JWT kid Injection (Hard)</h1>
    <p>POST /api/login {"username":"user"} → token. GET /api/admin.</p>
  </body></html>`);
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
  res.json({ flag: 'FLAG{jwt_kid_hard_ok}' });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[TokenService] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[TokenService] Visit http://localhost:' + PORT + ' to begin.\n');
});
