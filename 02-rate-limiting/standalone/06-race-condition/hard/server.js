/**
 * web-labs :: 02-rate-limiting :: 06-race-condition (hard)
 *
 * A "one free premium trial per account" feature. The check (has this
 * account already claimed a trial?) and write (mark trial as claimed)
 * are non-atomic. Parallel requests on the same account can all read
 * trial_claimed=false before any of them writes trial_claimed=true.
 *
 * This is more subtle than the coupon or balance races: the user IS
 * already authenticated, the endpoint looks like a simple settings
 * toggle, and nothing in the UI hints that parallelism matters.
 *
 * Grounded in: PortSwigger "limit overrun" race condition lab pattern;
 * real reports of trial abuse on subscription platforms.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10503;
const HOST = '0.0.0.0';

const accounts = {
  jdoe: { trial_claimed: false, trial_credits: 0, password: 'letmein' },
};
const sessions = {};
const crypto = require('crypto');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

function getUser(req) {
  const sid = (req.headers.cookie || '').match(/sess=([a-f0-9]+)/)?.[1];
  return sid && sessions[sid] ? sessions[sid] : null;
}

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.post('/login', (req, res) => {
  const { username = '', password = '' } = req.body;
  const acct = accounts[username];
  if (!acct || acct.password !== password) return res.status(401).json({ error: 'Invalid credentials' });
  const sid = crypto.randomBytes(8).toString('hex');
  sessions[sid] = username;
  res.setHeader('Set-Cookie', `sess=${sid}; Path=/; HttpOnly=false`);
  res.json({ ok: true, username });
});

app.post('/api/claim-trial', async (req, res) => {
  const username = getUser(req);
  if (!username) return res.status(401).json({ error: 'Login first: POST /login' });

  const acct = accounts[username];

  // 🚨 CHECK — not atomic with the write below
  if (acct.trial_claimed) {
    return res.status(400).json({ error: 'Trial already claimed for this account.' });
  }

  // Async gap
  await new Promise(r => setTimeout(r, 100));

  // 🚨 ACT
  acct.trial_claimed = true;
  acct.trial_credits += 50;

  const flag = acct.trial_credits >= 100 ? 'FLAG{race_condition_hard_ok}' : null;

  res.json({
    success: true,
    trial_credits: acct.trial_credits,
    trial_claimed: acct.trial_claimed,
    flag,
    note: flag
      ? 'Claimed the trial multiple times via parallel requests — non-atomic check-then-write.'
      : 'Trial claimed once. Race it in parallel to claim multiple times.',
  });
});

app.get('/api/status', (req, res) => {
  const username = getUser(req);
  if (!username) return res.status(401).json({ error: 'Login first' });
  res.json(accounts[username]);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Race Condition (hard) running at http://${HOST}:${PORT}`));
