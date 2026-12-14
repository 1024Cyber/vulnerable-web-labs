/**
 * web-labs :: 01-auth :: InternalHub (Boss App #2)
 *
 * Acme Corp's internal employee intranet. Four distinct auth
 * vulnerabilities chain together for a full, persistent backdoor that
 * survives the admin's own incident-response recovery attempt.
 *
 * Bug chain (no spoilers in code comments — see README.md):
 *   Stage 1 → Stage 2 → Stage 3 → Stage 4 → Persistent Backdoor
 *
 * Vulnerabilities present (not in chain order):
 *   🚨 [A] Session fixation on the "Emergency IT Access" magic-link flow
 *          (main login is genuinely fixed — regenerates + destroys)
 *   🚨 [B] /logout only clears the cookie client-side — the session
 *          record is never destroyed server-side
 *   🚨 [C] JWT algorithm confusion — RS256 pinned verification lets the
 *          token's own "alg" header switch to HS256 using the public
 *          key text as the HMAC secret
 *   🚨 [D] "Trust this device" endpoint is framable (no clickjacking
 *          protection) and trusts a client-supplied key identifier,
 *          and devices trusted this way are exempt from "Revoke All
 *          Sessions" — a real anti-pattern in "remember this device"
 *          features
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const cookie  = require('cookie-parser');
const crypto  = require('crypto');
const path    = require('path');

const PORT = process.env.PORT || 8999;
const HOST = process.env.HOST || '0.0.0.0';

// ─── "Directory" ────────────────────────────────────────────────────────────
const ADMIN = {
  username: 'msato',
  password: crypto.randomBytes(12).toString('hex'), // never needed to solve the chain
  email: 'msato@internalhub.acme.local',
  role: 'support', // the only role any real account ever holds — 'superadmin'
                    // exists purely as a JWT claim for break-glass emergency access
};

// sessionId -> { user, createdAt }  — 🚨 [B] entries are NEVER deleted on
// logout, only ever deleted by an explicit revoke-all call.
const sessions = {};

// pre-seeded "Emergency IT Access" magic link — represents a token the
// attacker obtained via a forwarded/leaked emergency-access email
// (a common real pretext for these flows).
const magicTokens = { 'emergency-access-9f8e7d6c': ADMIN.username };

// apiKey -> { user, createdAt, permanent: true } — 🚨 [D] devices trusted
// via this path are intentionally exempt from account-wide revocation,
// and the key value itself is attacker-suppliable.
const trustedBackdoorKeys = {};

// ─── JWT implementation (RS256, intentionally vulnerable verify()) ─────────
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

function b64url(input) {
  return Buffer.from(typeof input === 'string' ? input : JSON.stringify(input))
    .toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(input) {
  input = input.replace(/-/g, '+').replace(/_/g, '/');
  while (input.length % 4) input += '=';
  return Buffer.from(input, 'base64').toString('utf8');
}
function signRS256(payload) {
  const header = { alg: 'RS256', typ: 'JWT' };
  const signingInput = `${b64url(header)}.${b64url(payload)}`;
  const signature = crypto.sign('sha256', Buffer.from(signingInput), privateKey).toString('base64url');
  return `${signingInput}.${signature}`;
}

// 🚨 [C] Verification method is chosen by the token's own header instead
// of being pinned server-side — matches CVE-2026-22817 (Hono JWT
// middleware) and the classic "RS256 → HS256" confusion class.
function verifyToken(token) {
  const parts = (token || '').split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, signature] = parts;

  let header, payload;
  try {
    header = JSON.parse(b64urlDecode(headerB64));
    payload = JSON.parse(b64urlDecode(payloadB64));
  } catch { return null; }

  const signingInput = `${headerB64}.${payloadB64}`;

  if (header.alg === 'RS256') {
    try {
      const sigBuf = Buffer.from(signature.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
      return crypto.verify('sha256', Buffer.from(signingInput), publicKey, sigBuf) ? payload : null;
    } catch { return null; }
  }

  if (header.alg === 'HS256') {
    // 🚨 Public key PEM text used as the HMAC secret — it's PUBLIC.
    const expected = crypto.createHmac('sha256', publicKey).update(signingInput).digest('base64url');
    return expected === signature ? payload : null;
  }

  return null; // alg:none and anything else correctly rejected
}

// ─── Session helpers ────────────────────────────────────────────────────────
function ensureSession(req, res) {
  let sid = req.cookies.ih_session;
  if (!sid) sid = crypto.randomBytes(8).toString('hex');
  if (!sessions[sid]) sessions[sid] = { user: null, createdAt: Date.now() };
  res.cookie('ih_session', sid, { httpOnly: false });
  return sid;
}
function sessionUser(req) {
  const sid = req.cookies.ih_session;
  return sid && sessions[sid] && sessions[sid].user ? sessions[sid].user : null;
}
function requireAuth(req, res, next) {
  if (!sessionUser(req)) return res.status(401).send(page('Not logged in', `
    <div class="card"><h1>Not logged in</h1><p>Visit <a href="/login">/login</a> or use a valid access path.</p></div>
  `));
  next();
}

// ─── Express ──────────────────────────────────────────────────────────────
const app = express();
app.use(cookie());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use('/static', express.static(path.join(__dirname, 'public')));
app.get('/clickjack-poc.html', (req, res) => res.sendFile(path.join(__dirname, 'public', 'clickjack-poc.html')));

// ─── UI helpers ─────────────────────────────────────────────────────────────
const NAV = (user) => `
  <nav style="background:#0f1b2b;padding:10px 24px;display:flex;align-items:center;gap:20px;border-bottom:1px solid #1e3a5f;">
    <a href="/" style="color:#5ec2e6;font-weight:700;text-decoration:none;font-size:1.1em;">🏢 InternalHub</a>
    <span style="flex:1"></span>
    ${user
      ? `<a href="/dashboard" style="color:#c9d1d9;text-decoration:none;">Dashboard</a>
         <a href="/account/security" style="color:#c9d1d9;text-decoration:none;">Security</a>
         <span style="color:#5c7a99;">|</span>
         <span style="color:#5c7a99;font-size:0.9em;">${user}</span>
         <a href="/logout" style="color:#da3633;text-decoration:none;">Logout</a>`
      : `<a href="/login" style="color:#c9d1d9;text-decoration:none;">Login</a>`
    }
  </nav>`;

function page(title, body, user = null) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — InternalHub</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#0a1420;color:#c9d1d9;min-height:100vh}
    .wrap{max-width:720px;margin:40px auto;padding:0 16px}
    .card{background:#0f1b2b;border:1px solid #1e3a5f;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    h2{font-size:1.1em;margin:0 0 12px}
    input{display:block;width:100%;padding:8px 10px;background:#0a1420;border:1px solid #1e3a5f;
      color:#c9d1d9;border-radius:4px;margin-bottom:10px;box-sizing:border-box;font-size:0.95em}
    input:focus{outline:none;border-color:#5ec2e6}
    button,.btn{padding:8px 18px;background:#152a42;border:1px solid #1e3a5f;color:#c9d1d9;
      cursor:pointer;border-radius:4px;font-size:0.9em;text-decoration:none;display:inline-block}
    button.primary,.btn.primary{background:#1f6feb;border-color:#388bfd;color:#fff}
    button.danger,.btn.danger{background:#da3633;border-color:#f85149;color:#fff}
    button.warn,.btn.warn{background:#9e6a03;border-color:#bb8009;color:#fff}
    a{color:#5ec2e6;text-decoration:none} a:hover{text-decoration:underline}
    .flag{background:#0f2d1a;border:1px solid #2ea043;border-radius:6px;padding:14px;
      font-family:monospace;font-size:0.95em;color:#3fb950;margin:12px 0}
    .hint{background:#132436;border:1px solid #1e3a5f;border-radius:4px;padding:8px 12px;
      font-size:0.85em;color:#8ba3bf;margin-top:10px}
    .error{color:#f85149;font-size:0.9em;margin:6px 0}
    .success{color:#3fb950;font-size:0.9em;margin:6px 0}
    pre{background:#0a1420;border:1px solid #1e3a5f;padding:12px;border-radius:4px;
      overflow-x:auto;font-size:0.85em;line-height:1.5}
    .tag{display:inline-block;padding:2px 8px;border-radius:12px;font-size:0.75em;font-weight:600;background:#152a42;color:#5ec2e6}
  </style>
  </head><body>
  ${NAV(user)}
  <div class="wrap">${body}</div>
  </body></html>`;
}

// ─── Routes ─────────────────────────────────────────────────────────────────

app.get('/', (req, res) => {
  const user = sessionUser(req);
  res.send(page('InternalHub', `
    <div class="card" style="text-align:center;padding:48px 24px">
      <h1 style="font-size:2em;margin-bottom:8px">🏢 InternalHub</h1>
      <p style="color:#8ba3bf;margin-bottom:24px">Acme Corp's internal employee intranet.</p>
      ${user ? `<a href="/dashboard" class="btn primary">Go to dashboard</a>` : `<a href="/login" class="btn primary">Sign in</a>`}
    </div>
    <div class="card">
      <h2>🔍 Hacker Note</h2>
      <p style="color:#8ba3bf;font-size:0.9em;margin:0">
        This is a boss app — a realistic internal portal with <strong style="color:#c9d1d9">4 distinct chained bugs</strong>.
        The end goal isn't just admin access — it's a <strong style="color:#c9d1d9">persistent backdoor that survives
        the admin's own incident-response recovery attempt</strong>. Work through the chain in order.
        See README.md for the full scenario and stage-by-stage guide.
      </p>
    </div>
  `, user));
});

// Normal login — ✅ FIXED: genuinely regenerates and destroys the old session.
app.get('/login', (req, res) => {
  ensureSession(req, res);
  res.send(page('Login', `
    <div class="card">
      <h1>Employee Sign In</h1>
      <form method="POST" action="/login">
        <label style="font-size:0.85em;color:#8ba3bf">Username</label>
        <input type="text" name="username" autocomplete="username">
        <label style="font-size:0.85em;color:#8ba3bf">Password</label>
        <input type="password" name="password" autocomplete="current-password">
        <button class="primary" style="width:100%">Sign in</button>
      </form>
      <p class="hint">Lost your device? IT support offers an <a href="/emergency-access-info">Emergency Access</a> link via email.</p>
    </div>
  `));
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (username !== ADMIN.username || password !== ADMIN.password) {
    return res.status(401).send(page('Login Failed', `
      <div class="card"><h1>Sign in</h1><p class="error">Invalid credentials.</p><a href="/login" class="btn">Back</a></div>
    `));
  }
  // ✅ FIXED — proper regeneration AND invalidation of the old session
  const oldSid = req.cookies.ih_session;
  const newSid = crypto.randomBytes(8).toString('hex');
  sessions[newSid] = { user: username, createdAt: Date.now() };
  if (oldSid) delete sessions[oldSid];
  res.cookie('ih_session', newSid, { httpOnly: false });
  res.redirect('/dashboard');
});

app.get('/emergency-access-info', (req, res) => {
  res.send(page('Emergency Access', `
    <div class="card">
      <h1>Emergency IT Access</h1>
      <p style="color:#8ba3bf;font-size:0.9em">
        If you're locked out, IT support emails you a one-time access link:
        <code>/magic-login?token=&lt;token&gt;</code>. This feature was added
        last quarter by the platform team after the main login flow's session
        handling was already audited and fixed.
      </p>
    </div>
  `));
});

// 🚨 [A] VULNERABLE — magic-link auth authenticates whatever session
// cookie is currently present, without regenerating it. Built by a
// different team, later, under time pressure — the exact bug class the
// main login form above no longer has.
app.get('/magic-login', (req, res) => {
  const { token } = req.query;
  const username = magicTokens[token];
  if (!username) return res.status(400).send(page('Invalid link', `<div class="card"><p class="error">Invalid or expired access link.</p></div>`));

  const sid = ensureSession(req, res); // keeps whatever ID was already present
  sessions[sid].user = username;
  res.send(page('Access granted', `
    <div class="card">
      <h1>Emergency access granted</h1>
      <p class="success">Logged in as ${username} using session ${sid} (no regeneration happened).</p>
      <a href="/dashboard" class="btn primary">Continue to dashboard</a>
    </div>
  `));
});

// 🚨 [B] VULNERABLE — only clears the cookie in the response. The
// session record itself is never touched, so a party who already knows
// the old session ID (independent of this browser's cookie jar) keeps
// working indefinitely.
app.get('/logout', (req, res) => {
  res.clearCookie('ih_session');
  res.send(page('Logged out', `<div class="card"><h1>Logged out</h1><p>You've been signed out of this browser.</p></div>`));
});

app.get('/dashboard', requireAuth, (req, res) => {
  const user = sessionUser(req);
  res.send(page('Dashboard', `
    <div class="flag">
      🚩 STAGE 1 FLAG: IH{magic_link_session_fixation_got_admin_stage1}
    </div>
    <div class="card">
      <h1>Welcome, ${user}</h1>
      <p><span class="tag">role: support</span></p>
      <p style="color:#8ba3bf;font-size:0.9em">
        You have IT support access. Full internal tooling requires elevated
        access — see <a href="/api/token">/api/token</a> for your API credential,
        and check <a href="/keys/public.pem">/keys/public.pem</a> for how the
        internal API verifies tokens.
      </p>
    </div>
    <div class="card">
      <h2>Account Security</h2>
      <p style="color:#8ba3bf;font-size:0.9em">Manage active sessions and trusted devices at <a href="/account/security">/account/security</a>.</p>
    </div>
  `, user));
});

// Issues an RS256 JWT for the current session's role (always 'support' —
// no real account is ever assigned 'superadmin').
app.get('/api/token', requireAuth, (req, res) => {
  const user = sessionUser(req);
  const token = signRS256({ username: user, role: 'support', iat: Math.floor(Date.now() / 1000) });
  res.json({
    token,
    algorithm: 'RS256',
    note: 'Use this as Authorization: Bearer <token> on /api/internal/* endpoints.',
  });
});

// Public key is meant to be public — other internal services fetch this
// to verify tokens independently. Exposing it is not itself the bug.
app.get('/keys/public.pem', (req, res) => {
  res.type('text/plain').send(publicKey);
});

// Internal API — requires EITHER a superadmin-role bearer token, OR a
// trusted backdoor device key (see /account/security below).
function requireSuperadminOrBackdoor(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return res.status(401).json({ error: 'Missing Authorization: Bearer <token>' });

  if (trustedBackdoorKeys[token]) { req.accessVia = 'backdoor-key'; return next(); }

  const payload = verifyToken(token);
  if (payload && payload.role === 'superadmin') { req.accessVia = 'forged-jwt'; return next(); }

  return res.status(403).json({ error: 'superadmin role required' });
}

app.get('/api/internal/secrets', requireSuperadminOrBackdoor, (req, res) => {
  res.json({
    access_via: req.accessVia,
    flag: req.accessVia === 'backdoor-key'
      ? 'IH{clickjacked_trust_device_permanent_backdoor_final}'
      : 'IH{jwt_alg_confusion_superadmin_stage3}',
    secrets: {
      DB_HOST: 'db.internal.acme.local',
      DEPLOY_KEY: 'ih-deploy-8f3e2a1c9b7d6e5f',
      VPN_ROOT_CA: '-----BEGIN CERTIFICATE----- (redacted) -----END CERTIFICATE-----',
      JWT_PUBLIC_KEY_URL: '/keys/public.pem',
    },
  });
});

// ─── Account Security page ──────────────────────────────────────────────────

// Establishes a clean legitimate admin session — represents the real
// admin sitting down at their own browser to review account security.
app.get('/simulate-admin-security-visit', (req, res) => {
  const sid = crypto.randomBytes(8).toString('hex');
  sessions[sid] = { user: ADMIN.username, createdAt: Date.now() };
  res.cookie('ih_session', sid, { httpOnly: false });
  res.redirect('/account/security');
});

// 🚨 [D] No X-Frame-Options / frame-ancestors anywhere in this app —
// this page (and its "Revoke All Sessions" button in particular) can be
// framed and overlaid by an attacker-controlled page.
app.get('/account/security', requireAuth, (req, res) => {
  const user = sessionUser(req);
  res.send(page('Account Security', `
    <div class="card">
      <h1>🔒 Account Security</h1>
      <p style="color:#8ba3bf;font-size:0.9em;margin-bottom:16px">
        If you suspect your account is compromised, revoke every active
        session immediately.
      </p>
      <form method="POST" action="/account/security/revoke-all">
        <button class="danger" style="width:100%;padding:14px;font-size:1.05em">🔒 Revoke All Sessions</button>
      </form>
    </div>
    <div class="card">
      <h2>Trusted Devices</h2>
      <p style="color:#8ba3bf;font-size:0.9em;margin-bottom:16px">
        Mark this browser as a trusted device so it stays signed in even
        after a security lockdown.
      </p>
      <form method="POST" action="/account/security/trust-device">
        <button class="warn" style="width:100%">Trust This Device</button>
      </form>
    </div>
  `, user));
});

// 🚨 [D] No re-authentication, no CSRF token, framable — AND trusts a
// client-supplied key identifier instead of generating one server-side.
// Real anti-pattern: matches disclosed CSRF-able "add API key" / "add
// SSH key" account-persistence reports.
app.post('/account/security/trust-device', requireAuth, (req, res) => {
  const user = sessionUser(req);
  const supplied = (req.body && req.body.preferred_key || '').trim();
  const key = /^[a-zA-Z0-9-]{8,64}$/.test(supplied) ? supplied : crypto.randomBytes(16).toString('hex');

  trustedBackdoorKeys[key] = { user, createdAt: Date.now(), permanent: true };

  res.send(page('Device trusted', `
    <div class="card">
      <h1>Device trusted</h1>
      <p class="success">This device now stays signed in even through a full security lockdown.</p>
      <p style="color:#8ba3bf;font-size:0.85em">Device key: <code>${key}</code></p>
    </div>
  `, user));
});

// The genuine recovery action — kills every session belonging to this
// user. 🚨 But trustedBackdoorKeys are a separate store entirely,
// deliberately exempted from account-wide revocation, so this does NOT
// remove any key created above.
app.post('/account/security/revoke-all', requireAuth, (req, res) => {
  const user = sessionUser(req);
  let revoked = 0;
  for (const sid of Object.keys(sessions)) {
    if (sessions[sid].user === user) { delete sessions[sid]; revoked++; }
  }
  res.clearCookie('ih_session');
  res.send(page('Sessions revoked', `
    <div class="card">
      <h1>🔒 Security lockdown complete</h1>
      <p class="success">${revoked} active session(s) revoked. Every browser has been signed out.</p>
      <p style="color:#8ba3bf;font-size:0.85em">Trusted devices are kept signed in by design.</p>
    </div>
  `));
});

// ─── API: chain status ──────────────────────────────────────────────────────
app.get('/api/chain-status', (req, res) => {
  const user = sessionUser(req);
  res.json({
    logged_in_as: user,
    active_sessions: Object.keys(sessions).length,
    trusted_backdoor_keys: Object.keys(trustedBackdoorKeys).length,
    stage1_hint: 'GET /magic-login?token=emergency-access-9f8e7d6c with a self-chosen ih_session cookie',
    stage2_hint: 'GET /logout with that same cookie, then GET /dashboard with it again',
    stage3_hint: 'GET /api/token, GET /keys/public.pem, forge alg:HS256 with role:superadmin, hit /api/internal/secrets',
    stage4_hint: 'GET /simulate-admin-security-visit, then POST /account/security/trust-device with your own preferred_key, then confirm it survives POST /account/security/revoke-all',
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[InternalHub] Boss app running at http://${HOST}:${PORT}`);
  console.log('[InternalHub] Visit http://localhost:' + PORT + ' to begin.\n');
});
