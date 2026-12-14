/**
 * web-labs :: 01-auth :: ResetMe (Boss App #3)
 *
 * ResetMe is Vantage Corp's account-recovery service. Four distinct
 * bugs chain together into a full takeover of the protected admin
 * account (rwhitfield), entirely through the "forgot password" flow —
 * no credentials, no source code.
 *
 * Bug chain (no spoilers in code comments — see README.md):
 *   Stage 1 → Stage 2 → Stage 3 → Stage 4 → Full Account Takeover
 *
 * Vulnerabilities present (not in chain order):
 *   🚨 [A] User enumeration — /forgot-password returns a distinct
 *          message for a valid vs. invalid username
 *   🚨 [B] Predictable reset token — deterministic hash of username +
 *          a static salt, no per-request randomness
 *   🚨 [C] OTP resend abuse — /resend-otp echoes the freshly generated
 *          code back in the JSON response (leftover QA debug field)
 *   🚨 [D] Host Header injection — the password-change confirmation
 *          link is built from the raw, unvalidated Host header
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto  = require('crypto');

const PORT = process.env.PORT || 8998;
const HOST = process.env.HOST || '0.0.0.0';

// ─── "Directory" ────────────────────────────────────────────────────────────
// This salt was found hardcoded in a Vantage Corp public GitHub commit
// from 2024 (a real, common leak pattern) — that's how an external
// tester would know it, without needing source access to this app.
const TOKEN_SALT = 'vantage-2024-reset-salt';

const ADMIN = {
  username: 'rwhitfield',
  role: 'admin',
  email: 'rwhitfield@vantage-corp.local',
  phone: '+1-555-0199',
  password: 'Vantage-Original-Pw!',
  protected: true, // high-value account — requires OTP + email confirmation
};
const KNOWN_USERS = { [ADMIN.username]: ADMIN };

// username -> { token, createdAt }
const resetTokens = {};
// username -> bool — set once a valid token has been presented
const tokenVerified = {};
// username -> otp string — only issued for protected accounts
const pendingOtps = {};
// confirmToken -> { username, newPassword }
const confirmTokens = {};

function predictableToken(username) {
  // 🚨 [B] Deterministic — same input always produces the same token,
  // no randomness, no per-request secret.
  return crypto.createHash('sha256').update(`${username}:${TOKEN_SALT}`).digest('hex').slice(0, 32);
}

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ─── UI helpers ─────────────────────────────────────────────────────────────
function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — ResetMe</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#12100d;color:#e8e2d5;min-height:100vh}
    .wrap{max-width:720px;margin:40px auto;padding:0 16px}
    .card{background:#1a1712;border:1px solid #3a3223;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    h2{font-size:1.1em;margin:0 0 12px}
    input{display:block;width:100%;padding:8px 10px;background:#12100d;border:1px solid #3a3223;
      color:#e8e2d5;border-radius:4px;margin-bottom:10px;box-sizing:border-box;font-size:0.95em}
    input:focus{outline:none;border-color:#d4a24c}
    button{padding:8px 18px;background:#2a2417;border:1px solid #3a3223;color:#e8e2d5;
      cursor:pointer;border-radius:4px;font-size:0.9em}
    button.primary{background:#b8860b;border-color:#d4a24c;color:#fff}
    a{color:#d4a24c;text-decoration:none} a:hover{text-decoration:underline}
    .flag{background:#0f2d1a;border:1px solid #2ea043;border-radius:6px;padding:14px;
      font-family:monospace;font-size:0.95em;color:#3fb950;margin:12px 0}
    .hint{background:#221d14;border:1px solid #3a3223;border-radius:4px;padding:8px 12px;
      font-size:0.85em;color:#a89878;margin-top:10px}
    pre{background:#12100d;border:1px solid #3a3223;padding:12px;border-radius:4px;
      overflow-x:auto;font-size:0.85em;line-height:1.5}
  </style>
  </head><body>
  <nav style="background:#1a1712;padding:10px 24px;border-bottom:1px solid #3a3223;">
    <a href="/" style="color:#d4a24c;font-weight:700;text-decoration:none;font-size:1.1em;">🔑 ResetMe</a>
  </nav>
  <div class="wrap">${body}</div>
  </body></html>`;
}

// ─── Routes ─────────────────────────────────────────────────────────────────

app.get('/', (req, res) => {
  res.send(page('ResetMe', `
    <div class="card" style="text-align:center;padding:48px 24px">
      <h1 style="font-size:2em;margin-bottom:8px">🔑 ResetMe</h1>
      <p style="color:#a89878;margin-bottom:24px">Account recovery for Vantage Corp.</p>
      <a href="/forgot-password" style="color:#d4a24c">Forgot your password? →</a>
    </div>
    <div class="card">
      <h2>🔍 Hacker Note</h2>
      <p style="color:#a89878;font-size:0.9em;margin:0">
        This is a boss app — the entire recovery flow, chained. Target account:
        <code>${ADMIN.username}</code> (marked "protected" — extra OTP + email
        confirmation steps guard it). There are <strong style="color:#e8e2d5">4 distinct bugs</strong>
        to chain for a full takeover. See README.md.
      </p>
    </div>
  `));
});

app.get('/forgot-password', (req, res) => {
  res.send(page('Forgot Password', `
    <div class="card">
      <h1>Forgot your password?</h1>
      <form method="POST" action="/forgot-password">
        <label style="font-size:0.85em;color:#a89878">Username</label>
        <input type="text" name="username" autocomplete="username">
        <button class="primary" style="width:100%">Send reset link</button>
      </form>
    </div>
  `));
});

// 🚨 [A] User enumeration — distinct message for valid vs. invalid username.
app.post('/forgot-password', (req, res) => {
  const { username } = req.body || {};
  if (typeof username !== 'string' || !username) {
    return res.status(400).json({ error: 'username is required' });
  }

  if (!KNOWN_USERS[username]) {
    return res.status(404).json({ error: 'No account found with that username.' });
  }

  const token = predictableToken(username);
  resetTokens[username] = { token, createdAt: Date.now() };

  console.log(`[EMAIL to ${username}] Reset your password: http://localhost:${PORT}/reset-password?username=${username}&token=${token}`);

  res.json({
    status: 'sent',
    message: `A reset link has been sent to the email on file for ${username}.`,
  });
});

// 🚨 [B] Token accepted if it matches the deterministic, predictable
// algorithm — no check on whether /forgot-password was ever actually
// called by this requester.
app.post('/verify-reset-token', (req, res) => {
  const { username, token } = req.body || {};
  const user = KNOWN_USERS[username];
  if (!user) return res.status(404).json({ error: 'Unknown user.' });

  const expected = predictableToken(username);
  if (token !== expected) return res.status(401).json({ error: 'Invalid or expired token.' });

  tokenVerified[username] = true;

  if (user.protected) {
    const otp = String(Math.floor(1000 + Math.random() * 9000));
    pendingOtps[username] = otp;
    console.log(`[SMS to ${user.phone}] Your ResetMe verification code is ${otp}`);
    return res.json({
      status: 'otp_required',
      message: 'Token accepted. This is a protected account — enter the code sent via SMS to continue.',
      stage2_flag: 'RM{predictable_reset_token_stage2}',
    });
  }

  res.json({ status: 'ok', message: 'Token verified. Proceed to set a new password.' });
});

// 🚨 [C] Resend echoes the freshly generated code back in the response —
// a QA/debug field that never got stripped before shipping to prod.
app.post('/resend-otp', (req, res) => {
  const { username } = req.body || {};
  const user = KNOWN_USERS[username];
  if (!user || !user.protected) return res.status(400).json({ error: 'Not applicable for this account.' });
  if (!tokenVerified[username]) return res.status(400).json({ error: 'Verify your reset token first.' });

  const otp = String(Math.floor(1000 + Math.random() * 9000));
  pendingOtps[username] = otp;
  console.log(`[SMS to ${user.phone}] Your ResetMe verification code is ${otp}`);

  res.json({
    status: 'sent',
    message: 'A new code has been sent via SMS.',
    _debug_otp: otp, // 🚨 should never be here
    stage3_flag: 'RM{otp_resend_leak_stage3}',
  });
});

// Protected-account completion: requires token + otp, then (because
// it's high-value) doesn't apply the change directly — it emails a
// confirmation link first.
// 🚨 [D] That confirmation link is built from the raw, unvalidated
// Host header — same bug class as a classic Host Header Injection
// password-reset-poisoning report.
app.post('/reset-password', (req, res) => {
  const { username, token, otp, newPassword } = req.body || {};
  const user = KNOWN_USERS[username];
  if (!user) return res.status(404).json({ error: 'Unknown user.' });

  const expected = predictableToken(username);
  if (!tokenVerified[username] || token !== expected) {
    return res.status(401).json({ error: 'Verify your reset token first.' });
  }

  if (user.protected) {
    if (!pendingOtps[username] || otp !== pendingOtps[username]) {
      return res.status(401).json({ error: 'Invalid or missing OTP.' });
    }

    const confirmToken = crypto.randomBytes(16).toString('hex');
    confirmTokens[confirmToken] = { username, newPassword: newPassword || 'changed-via-resetme' };

    // 🚨 [D] req.headers.host is fully client-controlled
    const host = req.headers.host;
    console.log(`[EMAIL to ${username}] Confirm this password change: http://${host}/confirm-reset?token=${confirmToken}`);

    return res.json({
      status: 'confirmation_required',
      message: 'This account requires email confirmation before the password change takes effect. Check your email.',
    });
  }

  user.password = newPassword;
  res.json({ status: 'ok', message: `Password updated for ${username}.` });
});

// Finalizes the change — single-use confirmation token.
app.get('/confirm-reset', (req, res) => {
  const { token } = req.query;
  const record = confirmTokens[token];
  if (!record) return res.status(401).send(page('Invalid link', `<div class="card"><p>Invalid or expired confirmation link.</p></div>`));

  delete confirmTokens[token];
  const user = KNOWN_USERS[record.username];
  user.password = record.newPassword;

  const isAdmin = record.username === ADMIN.username;
  res.send(page('Password Changed', `
    ${isAdmin ? `<div class="flag">🚩 FINAL FLAG: RM{host_header_hijacked_confirm_full_takeover_final}</div>` : ''}
    <div class="card">
      <h1>Password changed</h1>
      <p>${record.username}'s password has been updated${isAdmin ? ' — full admin account takeover complete.' : '.'}</p>
    </div>
  `));
});

// ─── API: chain status ──────────────────────────────────────────────────────
app.get('/api/chain-status', (req, res) => {
  res.json({
    target: ADMIN.username,
    token_issued: !!resetTokens[ADMIN.username],
    token_verified: !!tokenVerified[ADMIN.username],
    otp_pending: !!pendingOtps[ADMIN.username],
    stage1_hint: 'POST /forgot-password with a guessed username and compare the response',
    stage2_hint: `POST /verify-reset-token with a token computed as sha256("${ADMIN.username}:<leaked salt>").slice(0,32)`,
    stage3_hint: 'POST /resend-otp for the target — read the code straight out of the JSON response',
    stage4_hint: 'POST /reset-password with token+otp while spoofing the Host header, then read the confirm link from the server console',
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ResetMe] Boss app running at http://${HOST}:${PORT}`);
  console.log('[ResetMe] Visit http://localhost:' + PORT + ' to begin.\n');
});
