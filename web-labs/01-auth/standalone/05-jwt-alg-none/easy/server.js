/**
 * web-labs :: 01-auth :: 05-jwt-alg-none (easy)
 *
 * Custom minimal JWT implementation (no external JWT library — this is
 * deliberate, so the vulnerable logic is fully visible in this file).
 *
 * The bug: verify() reads the "alg" field out of the attacker-controlled
 * header and BELIEVES it. If alg is "none", it skips signature
 * verification entirely and trusts the payload as-is. This is one of
 * the oldest JWT bugs and — per a bug bounty writeup from August 2026 —
 * still shows up on real, current targets.
 */

const express = require('express');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8401;
const HOST = process.env.HOST || '0.0.0.0';
const SECRET = 'a-reasonably-long-random-server-secret-key-2026';

function b64url(input) {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(input) {
  input = input.replace(/-/g, '+').replace(/_/g, '/');
  while (input.length % 4) input += '=';
  return Buffer.from(input, 'base64').toString('utf8');
}

function signToken(payload) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const headerB64 = b64url(JSON.stringify(header));
  const payloadB64 = b64url(JSON.stringify(payload));
  const signature = crypto.createHmac('sha256', SECRET).update(`${headerB64}.${payloadB64}`).digest('base64url');
  return `${headerB64}.${payloadB64}.${signature}`;
}

// 🚨 VULNERABLE verify — trusts the "alg" field from the token itself
function verifyToken(token) {
  const parts = token.split('.');
  if (parts.length < 2) return null;
  const [headerB64, payloadB64, signature] = parts;

  let header, payload;
  try {
    header = JSON.parse(b64urlDecode(headerB64));
    payload = JSON.parse(b64urlDecode(payloadB64));
  } catch {
    return null;
  }

  if (header.alg === 'none') {
    // 🚨 No signature required at all when the header says so
    return payload;
  }

  if (header.alg === 'HS256') {
    const expected = crypto.createHmac('sha256', SECRET).update(`${headerB64}.${payloadB64}`).digest('base64url');
    if (expected === signature) return payload;
  }

  return null;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  // Only a regular "user" role is ever issued a token here — that's the point.
  if (username === 'jdoe' && password === 'letmein') {
    const token = signToken({ username: 'jdoe', role: 'user' });
    return res.send(`
      <html><body style="font-family: sans-serif; max-width: 700px; margin: 60px auto;">
        <h1>Logged in as jdoe (role: user)</h1>
        <p>Your token:</p>
        <textarea style="width:100%; height:80px;">${token}</textarea>
        <p>Send this as: <code>Authorization: Bearer &lt;token&gt;</code> to <code>/admin</code></p>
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

  if (payload.role !== 'admin') {
    return res.status(403).send(`Forbidden — your role is "${payload.role}", not admin.`);
  }

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Admin Panel</h1>
      <p style="color: green;"><b>FLAG{jwt_alg_none_easy_ok}</b><br>You forged an unsigned admin token.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] JWT alg:none (easy) running at http://${HOST}:${PORT}`));
