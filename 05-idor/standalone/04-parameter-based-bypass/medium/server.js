/**
 * web-labs :: 05-idor :: Parameter-Based Bypass — Medium
 *
 * AccountPortal's balance endpoint accepts both the current field name
 * (`accountId`) and a legacy one (`account_id`) kept for an old mobile
 * client that never updated. The ownership check validates the NEW
 * field. The actual database lookup, written against the OLD field for
 * backwards compatibility, uses whichever one is present — and never
 * re-validates it.
 *
 * 🚨 VULNERABLE: `accountId` is checked against your session; `account_id`
 * (if sent) silently overrides which account is actually looked up.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13302;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
const accounts = [{ id: 1, balance: 184302.55, notes: 'FLAG{param_bypass_medium_ok}' }];
let nextUserId = 2;
const tokens = {};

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
    <h1>🏦 AccountPortal — Parameter-Based Bypass (Medium)</h1>
    <p>POST /api/accounts/balance accepts {accountId} (current) and {account_id} (legacy, for an old client).</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  if (users.some((u) => u.username === username)) return res.status(409).json({ error: 'username taken' });
  const id = nextUserId++;
  users.push({ id, username, password });
  accounts.push({ id, balance: 0, notes: '(nothing interesting here)' });
  res.json({ status: 'registered', id });
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = users.find((u) => u.username === username && u.password === password);
  if (!user) return res.status(401).json({ error: 'invalid credentials' });
  const token = crypto.randomBytes(16).toString('hex');
  tokens[token] = user.id;
  res.json({ status: 'ok', token, userId: user.id });
});

app.post('/api/accounts/balance', auth, (req, res) => {
  const claimedId = Number(req.body.accountId);
  if (claimedId !== req.userId) return res.status(403).json({ error: 'forbidden' });

  // 🚨 VULNERABLE — legacy field, kept for an old client, never checked.
  const lookupId = req.body.account_id !== undefined ? Number(req.body.account_id) : claimedId;
  const account = accounts.find((a) => a.id === lookupId);
  if (!account) return res.status(404).json({ error: 'not found' });
  res.json(account);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[AccountPortal] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[AccountPortal] Visit http://localhost:' + PORT + ' to begin.\n');
});
