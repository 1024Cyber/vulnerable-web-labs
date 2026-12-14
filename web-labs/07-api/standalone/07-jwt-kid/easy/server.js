/**
 * web-labs :: 07-api :: JWT "kid" Header Injection — Easy
 *
 * TokenService verifies JWTs by looking up the signing key from the
 * token's own `kid` (Key ID) header — a legitimate, common pattern for
 * supporting key rotation. The lookup doesn't check whether the key
 * actually exists before using it.
 *
 * 🚨 VULNERABLE: an unknown `kid` resolves to `undefined`, and the HMAC
 * call silently falls back to an empty-string secret — which an
 * attacker can just use themselves to sign their own token.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 15601;
const HOST = process.env.HOST || '0.0.0.0';

const KEYS = { prod: crypto.randomBytes(24).toString('hex') };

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
// 🚨 VULNERABLE — `KEYS[kid]` can be undefined; falls back to '' instead of rejecting.
function verifyJWT(token) {
  const parts = String(token).split('.');
  if (parts.length !== 3) throw new Error('malformed token');
  const [h, p, s] = parts;
  const header = JSON.parse(b64urlDecode(h));
  const key = KEYS[header.kid] || '';
  const expectedSig = b64url(crypto.createHmac('sha256', key).update(h + '.' + p).digest());
  if (expectedSig !== s) throw new Error('bad signature');
  return JSON.parse(b64urlDecode(p));
}

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🔑 TokenService — JWT kid Injection (Easy)</h1>
    <p>POST /api/login {"username":"user"} → token. GET /api/admin with Authorization: Bearer &lt;token&gt;.</p>
  </body></html>`);
});

app.post('/api/login', (req, res) => {
  const username = String((req.body && req.body.username) || 'guest');
  const token = signJWT({ username, role: 'user' }, KEYS.prod, { kid: 'prod' });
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
  res.json({ flag: 'FLAG{jwt_kid_easy_ok}' });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[TokenService] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[TokenService] Visit http://localhost:' + PORT + ' to begin.\n');
});
