/**
 * web-labs :: 02-rate-limiting :: ThrottleBank (Boss App)
 *
 * A mock fintech API with three chained rate-limiting vulnerabilities.
 * Each one on its own has limited impact — together, they result in
 * a full account drain from an account you don't have credentials for.
 *
 * Bug chain:
 *   🚨 [A] No rate limit on /api/login → credential stuffing
 *   🚨 [B] No rate limit on /api/verify-otp → OTP brute force
 *   🚨 [C] TOCTOU race on /api/transfer → double-spend the balance
 *
 * Stage 1: Credential stuff the login → get a session
 * Stage 2: Brute force the 4-digit OTP → get a transfer token
 * Stage 3: Race the transfer endpoint → drain more than the balance allows
 * Final flag appears when attacker balance exceeds 500
 */

const express = require('express');
const crypto  = require('crypto');
const path    = require('path');

const PORT = process.env.PORT || 10000;
const HOST = '0.0.0.0';

// ── Database ──────────────────────────────────────────────────────────────────
const users = {
  jdoe:   { password: 'letmein123', balance: 500, otp: null, session: null },
  victim: { password: 'sunshine99', balance: 1000, otp: null, session: null },
};
const attacker = { balance: 0 };
const transferTokens = {}; // token -> { from, authorized, used }

// ── Helpers ───────────────────────────────────────────────────────────────────
function genSession() { return crypto.randomBytes(8).toString('hex'); }
function genOtp()     { return String(Math.floor(Math.random() * 10000)).padStart(4, '0'); }
function getSession(req) {
  const m = (req.headers.cookie || '').match(/tb_sess=([a-f0-9]+)/);
  return m ? m[1] : null;
}
function sessionUser(req) {
  const sid = getSession(req);
  return sid ? Object.entries(users).find(([, u]) => u.session === sid) : null;
}

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ── Homepage ──────────────────────────────────────────────────────────────────
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

// ─── STAGE 1: Credential Stuffing ────────────────────────────────────────────
// 🚨 [A] No rate limit
app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = users[username];
  if (!user || user.password !== password) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  // Issue a session
  const sid = genSession();
  user.session = sid;
  // Issue OTP for the second factor
  const otp = genOtp();
  user.otp = otp;
  console.log(`[LOGIN] ${username} authenticated → OTP: ${otp}`);
  res.setHeader('Set-Cookie', `tb_sess=${sid}; Path=/; HttpOnly=false`);
  res.json({ ok: true, message: '2FA code sent to registered phone (check server console for lab)', requires_otp: true });
});

// ─── STAGE 2: OTP Brute Force ─────────────────────────────────────────────────
// 🚨 [B] No rate limit on OTP verification
app.post('/api/verify-otp', (req, res) => {
  const entry = sessionUser(req);
  if (!entry) return res.status(401).json({ error: 'Not logged in' });
  const [username, user] = entry;
  const { otp } = req.body || {};

  if (otp !== user.otp) {
    return res.status(401).json({ error: 'Incorrect OTP', hint: 'No rate limit here — keep trying.' });
  }

  // OTP correct — issue a transfer token (one-time use)
  const token = crypto.randomBytes(12).toString('hex');
  transferTokens[token] = { from: username, authorized: true, used: false };
  user.otp = null; // invalidate OTP
  console.log(`[OTP VERIFIED] ${username} → transfer token: ${token}`);
  res.json({ ok: true, transfer_token: token, message: 'Identity verified. Use transfer_token for transfers.' });
});

// ─── STAGE 3: TOCTOU Race on Transfer ────────────────────────────────────────
// 🚨 [C] Check-then-act with async gap
app.post('/api/transfer', async (req, res) => {
  const { transfer_token, amount, to = 'attacker' } = req.body || {};
  const entry = sessionUser(req);
  if (!entry) return res.status(401).json({ error: 'Not logged in' });
  const [username, user] = entry;

  const tokenEntry = transferTokens[transfer_token];
  if (!tokenEntry || tokenEntry.from !== username) {
    return res.status(401).json({ error: 'Invalid transfer token' });
  }
  if (tokenEntry.used) {
    return res.status(400).json({ error: 'Transfer token already used' });
  }

  const amt = parseFloat(amount);
  if (isNaN(amt) || amt <= 0) return res.status(400).json({ error: 'Invalid amount' });

  // 🚨 CHECK balance
  if (user.balance < amt) {
    return res.status(400).json({ error: `Insufficient funds. Balance: ${user.balance}` });
  }

  // Simulate async DB write (the race window)
  await new Promise(r => setTimeout(r, 100));

  // 🚨 ACT — multiple parallel requests all passed the check above
  tokenEntry.used = true;
  user.balance    -= amt;
  attacker.balance += amt;

  const flag = attacker.balance >= 500 ? 'TB{throttlebank_fully_drained_all_3_stages}' : null;

  res.json({
    ok: true,
    transferred: amt,
    victim_balance: user.balance,
    attacker_balance: attacker.balance,
    flag,
    stage3_note: flag
      ? 'You transferred more than the available balance via TOCTOU race. Full chain complete.'
      : `Race more transfers in parallel. Attacker balance: ${attacker.balance}/500 needed.`,
  });
});

// ─── Status ───────────────────────────────────────────────────────────────────
app.get('/api/status', (req, res) => {
  const entry = sessionUser(req);
  res.json({
    logged_in_as: entry ? entry[0] : null,
    attacker_balance: attacker.balance,
    user_balances: Object.fromEntries(Object.entries(users).map(([k, v]) => [k, v.balance])),
    flag: attacker.balance >= 500 ? 'TB{throttlebank_fully_drained_all_3_stages}' : null,
    chain_progress: {
      stage1_cred_stuffing: entry ? `✓ logged in as ${entry[0]}` : '✗ not logged in',
      stage2_otp_bypass:    Object.values(transferTokens).some(t => t.authorized) ? '✓ transfer token issued' : '✗ need OTP bypass',
      stage3_race:          attacker.balance > 0 ? `✓ ${attacker.balance} transferred` : '✗ need race condition',
    },
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ThrottleBank] Boss app running at http://${HOST}:${PORT}`);
  console.log(`[ThrottleBank] Accounts: jdoe / letmein123 (balance: 500) | victim / sunshine99 (balance: 1000)`);
  console.log(`[ThrottleBank] Chain: credential stuff → OTP brute → TOCTOU race\n`);
});
