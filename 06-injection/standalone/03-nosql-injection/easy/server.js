/**
 * web-labs :: 06-injection :: NoSQL Injection — Easy
 *
 * LoginPortal — a Mongo-style document store queried directly from the
 * parsed JSON request body. Send a string and it's an equality match.
 * Send an OBJECT with an operator key instead, and the "query" becomes
 * whatever that operator means.
 *
 * 🚨 VULNERABLE: `{"password": {"$ne": null}}` matches any document
 * whose password field isn't null — i.e. every document.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 14201;
const HOST = process.env.HOST || '0.0.0.0';

const ADMIN_PASSWORD = crypto.randomBytes(12).toString('hex'); // unguessable — injection is the only path in
const users = [{ username: 'admin', password: ADMIN_PASSWORD, secret: 'FLAG{nosql_injection_easy_ok}' }];

// Mongo-style operator matcher — this part is NOT the bug; it's just
// how a real document-store query layer works.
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
    <h1>🔐 LoginPortal — NoSQL Injection (Easy)</h1>
    <p>POST /api/login (JSON body) {"username":"...","password":"..."}</p>
  </body></html>`);
});

// 🚨 VULNERABLE — request body fields go straight into the query, as
// whatever JSON type they arrive in.
app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = users.find((u) => matchOperator(u.username, username) && matchOperator(u.password, password));
  if (!user) return res.status(401).json({ error: 'invalid credentials' });
  res.json({ status: 'ok', secret: user.secret });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[LoginPortal] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[LoginPortal] Visit http://localhost:' + PORT + ' to begin.\n');
});
