/**
 * web-labs :: 06-injection :: NoSQL Injection — Hard
 *
 * Both endpoints now require every field to be a plain string —
 * object-based operator injection ($ne, $gt, ...) is genuinely closed
 * everywhere. But "must be a string" doesn't mean "is used safely": a
 * fuzzy-password-hint feature runs the submitted password STRING
 * directly as a regex pattern against the stored password.
 *
 * 🚨 VULNERABLE: the password string becomes `new RegExp(password)` —
 * a regex-based blind oracle, no operator objects required at all.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 14203;
const HOST = process.env.HOST || '0.0.0.0';

const ADMIN_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ username: 'admin', password: ADMIN_PASSWORD, secret: 'FLAG{nosql_injection_hard_ok}' }];

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🔐 LoginPortal — NoSQL Injection (Hard)</h1>
    <p>POST /api/login {"username":"...","password":"..."} — both must be strings now. Fuzzy password matching is on.</p>
  </body></html>`);
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  // ✅ type check genuinely closes the object-operator trick
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'invalid input' });
  }
  const user = users.find((u) => u.username === username);
  if (!user) return res.status(401).json({ error: 'invalid credentials' });

  // 🚨 VULNERABLE — "fuzzy match" feature: the password string is run
  // as a regex pattern against the stored password, not compared to it.
  let matches;
  try {
    matches = new RegExp(password).test(user.password);
  } catch {
    matches = false;
  }
  if (!matches) return res.status(401).json({ error: 'invalid credentials' });
  res.json({ status: 'ok', secret: user.secret });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[LoginPortal] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[LoginPortal] Visit http://localhost:' + PORT + ' to begin.\n');
});
