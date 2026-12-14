/**
 * web-labs :: 08-business-logic :: Self-Approval Flaw — Hard
 *
 * The single-expense approve endpoint now correctly derives the
 * approver from the real session and genuinely blocks self-approval.
 * A newer "bulk approve" feature, for managers clearing a backlog of
 * requests at once, was written separately and never got the same
 * check.
 *
 * 🚨 VULNERABLE: POST /api/expenses/bulk-approve {ids:[...]} approves
 * every listed expense, including the caller's own.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 16403;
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
    <h1>💰 ExpenseApprove — Self-Approval (Hard)</h1>
    <p>POST /api/expenses/:id/approve (fixed) and POST /api/expenses/bulk-approve {"ids":[...]}.</p>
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

// ✅ FIXED — derives the approver from the real session, genuinely
// blocks self-approval.
app.post('/api/expenses/:id/approve', auth, (req, res) => {
  const expense = requests.find((r) => r.id === Number(req.params.id));
  if (!expense) return res.status(404).json({ error: 'not found' });
  if (req.userId === expense.requesterId) {
    return res.status(403).json({ error: 'cannot approve your own expense' });
  }
  expense.approved = true;
  expense.approvedBy = req.userId;
  res.json({ status: 'approved', expense });
});

// 🚨 VULNERABLE — same self-check was never added here.
app.post('/api/expenses/bulk-approve', auth, (req, res) => {
  const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids.map(Number) : [];
  const approved = [];
  for (const id of ids) {
    const expense = requests.find((r) => r.id === id);
    if (!expense) continue;
    expense.approved = true;
    expense.approvedBy = req.userId;
    approved.push(expense);
  }
  const result = { status: 'bulk-approved', approved };
  if (approved.some((e) => e.approvedBy === e.requesterId)) {
    result.flag = 'FLAG{self_approval_hard_ok}';
  }
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ExpenseApprove] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[ExpenseApprove] Visit http://localhost:' + PORT + ' to begin.\n');
});
