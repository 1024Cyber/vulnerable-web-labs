/**
 * web-labs :: 08-business-logic :: Self-Approval Flaw — Medium
 *
 * ExpenseApprove now checks that the approver isn't the requester —
 * but it checks a client-supplied `approverId` field in the request
 * body, not the actual authenticated session's identity.
 *
 * 🚨 VULNERABLE: declare yourself as someone else and the self-check
 * passes trivially, while the approval is still recorded against
 * YOUR real session.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 16402;
const HOST = process.env.HOST || '0.0.0.0';

const users = [];
let nextUserId = 1;
const tokens = {};
const requests = [];
let nextRequestId = 1;

const app = express();
app.use(express.json());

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
    <h1>💰 ExpenseApprove — Self-Approval (Medium)</h1>
    <p>POST /api/expenses/:id/approve {"approverId":n} — self-approval is checked now.</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  const id = nextUserId++;
  users.push({ id, username, password });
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

app.post('/api/expenses', auth, (req, res) => {
  const amount = Number((req.body && req.body.amount) || 0);
  const id = nextRequestId++;
  requests.push({ id, requesterId: req.userId, amount, approved: false });
  res.json({ status: 'submitted', id });
});

// 🚨 VULNERABLE — checks a CLIENT-SUPPLIED approverId, not req.userId.
app.post('/api/expenses/:id/approve', auth, (req, res) => {
  const expense = requests.find((r) => r.id === Number(req.params.id));
  if (!expense) return res.status(404).json({ error: 'not found' });
  const claimedApproverId = Number((req.body && req.body.approverId) || req.userId);
  if (claimedApproverId === expense.requesterId) {
    return res.status(403).json({ error: 'cannot approve your own expense' });
  }
  expense.approved = true;
  expense.approvedBy = req.userId; // the REAL approver is still you
  const result = { status: 'approved', expense };
  if (expense.approved && expense.approvedBy === expense.requesterId) {
    result.flag = 'FLAG{self_approval_medium_ok}';
  }
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ExpenseApprove] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[ExpenseApprove] Visit http://localhost:' + PORT + ' to begin.\n');
});
