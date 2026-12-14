/**
 * web-labs :: 01-auth :: 05-jwt-alg-none (medium)
 *
 * The alg:none bug is fixed here — verify() only ever accepts HS256 and
 * ignores whatever "alg" the token claims otherwise. So far so good.
 *
 * The remaining bug: the HMAC secret is a short, dictionary-guessable
 * word. Anyone can grab a valid token, run it offline through a
 * cracking tool (hashcat mode 16500, or jwt_tool's built-in cracker)
 * against a small wordlist, recover the secret in seconds, and then
 * forge whatever payload they want — including role: admin.
 */

const express = require('express');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8402;
const HOST = process.env.HOST || '0.0.0.0';

// 🚨 Weak secret — sits in any top-1000 password/wordlist
const SECRET = 'letmein123';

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

// ✅ alg is pinned — only HS256 is ever accepted, regardless of the
// token's own header claim.
function verifyToken(token) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, signature] = parts;

  let payload;
  try {
    payload = JSON.parse(b64urlDecode(payloadB64));
  } catch {
    return null;
  }

  const expected = crypto.createHmac('sha256', SECRET).update(`${headerB64}.${payloadB64}`).digest('base64url');
  if (expected !== signature) return null;
  return payload;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (username === 'jdoe' && password === 'letmein') {
    const token = signToken({ username: 'jdoe', role: 'user' });
    return res.send(`
      <html><body style="font-family: sans-serif; max-width: 700px; margin: 60px auto;">
        <h1>Logged in as jdoe (role: user)</h1>
        <p>Your token:</p>
        <textarea style="width:100%; height:80px;">${token}</textarea>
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
      <p style="color: green;"><b>FLAG{jwt_weak_secret_medium_ok}</b><br>You cracked the HMAC secret and forged an admin token.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] JWT Weak Secret (medium) running at http://${HOST}:${PORT}`));
