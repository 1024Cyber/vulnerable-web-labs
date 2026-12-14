/**
 * web-labs :: 01-auth :: 05-jwt-alg-none (hard)
 *
 * Both earlier bugs are fixed: alg:none is rejected, and this app signs
 * with RS256 (asymmetric) using a real 2048-bit RSA keypair — no weak
 * shared secret to crack.
 *
 * The remaining bug is algorithm confusion. The server exposes its
 * RS256 public key at /public-key.pem (normal and expected — that's
 * how RS256 verification is supposed to work, other services need it).
 * But verify() still lets the TOKEN's own "alg" header decide which
 * verification path to take. If alg says "HS256", the code passes the
 * "key" variable into an HMAC function instead of RSA verification —
 * and that "key" variable is the RSA PUBLIC key string, which is not
 * secret at all. Attacker signs their own token with HS256 using the
 * public key text as the HMAC key, and the server's confused verifier
 * accepts it as genuine.
 *
 * This matches CVE-2026-22817 (Hono JWT middleware, Jan 2026) almost
 * exactly, and is one of the most well-known real JWT bug classes.
 */

const express = require('express');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8403;
const HOST = process.env.HOST || '0.0.0.0';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

function b64url(input) {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(input) {
  input = input.replace(/-/g, '+').replace(/_/g, '/');
  while (input.length % 4) input += '=';
  return Buffer.from(input, 'base64').toString('utf8');
}

function signRS256(payload) {
  const header = { alg: 'RS256', typ: 'JWT' };
  const headerB64 = b64url(JSON.stringify(header));
  const payloadB64 = b64url(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = crypto.sign('sha256', Buffer.from(signingInput), privateKey).toString('base64url');
  return `${signingInput}.${signature}`;
}

// 🚨 VULNERABLE — verification method is chosen by the token's own
// header instead of being pinned by the server.
function verifyToken(token) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, signature] = parts;

  let header, payload;
  try {
    header = JSON.parse(b64urlDecode(headerB64));
    payload = JSON.parse(b64urlDecode(payloadB64));
  } catch {
    return null;
  }

  const signingInput = `${headerB64}.${payloadB64}`;

  if (header.alg === 'RS256') {
    try {
      const sigBuf = Buffer.from(signature.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
      const ok = crypto.verify('sha256', Buffer.from(signingInput), publicKey, sigBuf);
      return ok ? payload : null;
    } catch {
      return null;
    }
  }

  if (header.alg === 'HS256') {
    // 🚨 Public key text used as an HMAC secret — but it's PUBLIC.
    const expected = crypto.createHmac('sha256', publicKey).update(signingInput).digest('base64url');
    if (expected === signature) return payload;
    return null;
  }

  return null; // alg:none and anything else still correctly rejected
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

// Public key is meant to be public — other services would fetch this
// to verify tokens independently. Exposing it is not itself the bug.
app.get('/public-key.pem', (req, res) => {
  res.type('text/plain').send(publicKey);
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (username === 'jdoe' && password === 'letmein') {
    const token = signRS256({ username: 'jdoe', role: 'user' });
    return res.send(`
      <html><body style="font-family: sans-serif; max-width: 700px; margin: 60px auto;">
        <h1>Logged in as jdoe (role: user)</h1>
        <p>Your token (RS256-signed):</p>
        <textarea style="width:100%; height:100px;">${token}</textarea>
        <p>Public key for verification: <a href="/public-key.pem">/public-key.pem</a></p>
      </body></html>
    `);
  }
  res.status(401).send('Invalid credentials. (Hint: jdoe / letmein). <a href="/login">Back</a>');
});

app.get('/admin', (req, res) => {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).send('Missing Authorization: Bearer <token> header.');

  const payload = verifyToken(token);
  if (!payload) return res.status(401).send('Invalid token.');
  if (payload.role !== 'admin') return res.status(403).send(`Forbidden — your role is "${payload.role}", not admin.`);

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Admin Panel</h1>
      <p style="color: green;"><b>FLAG{jwt_algorithm_confusion_hard_ok}</b><br>You used the public RS256 key as an HMAC secret to forge an admin token.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] JWT Algorithm Confusion (hard) running at http://${HOST}:${PORT}`));
