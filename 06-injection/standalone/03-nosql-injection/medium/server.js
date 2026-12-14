/**
 * web-labs :: 06-injection :: NoSQL Injection — Medium
 *
 * /api/login now requires username and password to be plain strings —
 * the $ne trick is blocked there. A separate account-recovery endpoint,
 * added later and sharing the same underlying matcher, was never given
 * the same type check.
 *
 * 🚨 VULNERABLE: POST /api/account/recover still accepts operator
 * objects for its fields.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 14202;
const HOST = process.env.HOST || '0.0.0.0';

const ADMIN_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ username: 'admin', password: ADMIN_PASSWORD, securityAnswer: crypto.randomBytes(8).toString('hex'), secret: 'FLAG{nosql_injection_medium_ok}' }];

function matchOperator(fieldValue, condition) {
  if (condition && typeof condition === 'object' && !Array.isArray(condition)) {
    return Object.entries(condition).every(([op, val]) => {
      switch (op) {
        case '$ne': return fieldValue !== val;
        case '$gt': return fieldValue > val;
        case '$gte': return fieldValue >= val;
        case '$lt': return fieldValue < val;
        case '$in': return Array.isArray(val) && val.includes(fieldValue);
        default: return false;
      }
    });
  }
  return fieldValue === condition;
}

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🔐 LoginPortal — NoSQL Injection (Medium)</h1>
    <p>POST /api/login (strings only now) and POST /api/account/recover {username, securityAnswer}.</p>
  </body></html>`);
});

// ✅ FIXED — both fields must be plain strings.
app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'invalid input' });
  }
  const user = users.find((u) => matchOperator(u.username, username) && matchOperator(u.password, password));
  if (!user) return res.status(401).json({ error: 'invalid credentials' });
  res.json({ status: 'ok', secret: user.secret });
});

// 🚨 VULNERABLE — same matcher, no type check at all.
app.post('/api/account/recover', (req, res) => {
  const { username, securityAnswer } = req.body || {};
  const user = users.find((u) => matchOperator(u.username, username) && matchOperator(u.securityAnswer, securityAnswer));
  if (!user) return res.status(401).json({ error: 'incorrect answer' });
  res.json({ status: 'recovered', secret: user.secret });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[LoginPortal] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[LoginPortal] Visit http://localhost:' + PORT + ' to begin.\n');
});
