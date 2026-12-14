/**
 * web-labs :: 01-auth :: SocialConnect (Boss App)
 *
 * A realistic "social SaaS" platform with four distinct auth vulnerabilities
 * that chain together for a full admin account takeover. No single bug gets
 * you all the way — you need to work through the chain.
 *
 * Bug chain (no spoilers in the code comments — see README.md):
 *   Stage 1 → Stage 2 → Stage 3 → Stage 4 → Full Admin Takeover
 *
 * Vulnerabilities present (not in chain order):
 *   🚨 [A] User enumeration via distinct login error messages
 *   🚨 [B] SQL injection on the login endpoint (raw string concatenation)
 *   🚨 [C] Mass assignment on /api/signup (spread body onto user object)
 *   🚨 [D] JWT weak HS256 secret (crackable in seconds)
 *   🚨 [E] OAuth link-account flow has no state parameter → CSRF
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express  = require('express');
const cookie   = require('cookie-parser');
const crypto   = require('crypto');
const path     = require('path');
const initSql  = require('sql.js');

const PORT = process.env.PORT || 9000;
const HOST = process.env.HOST || '0.0.0.0';

// ─── JWT implementation (intentionally vulnerable) ────────────────────────────
const JWT_SECRET = 'sc2024!'; // 🚨 [D] weak, dictionary-crackable secret

function b64url(v) {
  return Buffer.from(typeof v === 'string' ? v : JSON.stringify(v))
    .toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function b64urlDecode(s) {
  s = s.replace(/-/g,'+').replace(/_/g,'/');
  while (s.length % 4) s += '=';
  return Buffer.from(s, 'base64').toString('utf8');
}
function signJwt(payload) {
  const h = b64url({alg:'HS256',typ:'JWT'});
  const p = b64url(payload);
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${sig}`;
}
function verifyJwt(token) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(b64urlDecode(parts[1]));
    const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${parts[0]}.${parts[1]}`).digest('base64url');
    return expected === parts[2] ? payload : null;
  } catch { return null; }
}

// ─── Database ─────────────────────────────────────────────────────────────────
let db;
const sessions = {};        // sessionId → username
const pendingOauthCodes = {}; // code → google_identity

async function initDb() {
  const SQL = await initSql();
  db = new SQL.Database();
  db.run(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email    TEXT NOT NULL,
      password TEXT NOT NULL,
      role     TEXT NOT NULL DEFAULT 'user',
      google_id TEXT
    );
  `);
  db.run(`
    INSERT INTO users (username, email, password, role) VALUES
      ('admin',    'admin@socialconnect.local',  'Adm1n-Passw0rd-2024!', 'admin'),
      ('jdoe',     'jdoe@example.com',           'letmein123',           'user'),
      ('mklein',   'mklein@example.com',          'sunshine99',          'user'),
      ('sarah_dev','sarah@example.com',           'devpass!2024',        'user');
  `);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function sessionUser(req) {
  const sid = req.cookies.sc_session;
  return sid && sessions[sid] ? sessions[sid] : null;
}
function requireAuth(req, res, next) {
  if (!sessionUser(req)) return res.redirect('/login?next=' + encodeURIComponent(req.path));
  next();
}
function requireAdmin(req, res, next) {
  const u = sessionUser(req);
  if (!u) return res.redirect('/login');
  const stmt = db.prepare('SELECT role FROM users WHERE username = :u');
  stmt.bind({':u': u}); let row = null;
  if (stmt.step()) row = stmt.getAsObject();
  stmt.free();
  if (!row || row.role !== 'admin') return res.status(403).send(page('Forbidden', '<p>Admin access required.</p>'));
  next();
}
function queryUser(username) {
  const stmt = db.prepare('SELECT * FROM users WHERE username = :u');
  stmt.bind({':u': username}); let row = null;
  if (stmt.step()) row = stmt.getAsObject();
  stmt.free();
  return row;
}
function newSession(username) {
  const sid = crypto.randomBytes(16).toString('hex');
  sessions[sid] = username;
  return sid;
}

// ─── Express ──────────────────────────────────────────────────────────────────
const app = express();
app.use(cookie());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// ─── UI helpers ───────────────────────────────────────────────────────────────
const NAV = (user) => `
  <nav style="background:#161b22;padding:10px 24px;display:flex;align-items:center;gap:20px;border-bottom:1px solid #30363d;">
    <a href="/" style="color:#388bfd;font-weight:700;text-decoration:none;font-size:1.1em;">SocialConnect</a>
    <span style="flex:1"></span>
    ${user
      ? `<a href="/feed" style="color:#c9d1d9;text-decoration:none;">Feed</a>
         <a href="/settings" style="color:#c9d1d9;text-decoration:none;">Settings</a>
         <span style="color:#8b949e;">|</span>
         <span style="color:#8b949e;font-size:0.9em;">${user}</span>
         <a href="/logout" style="color:#da3633;text-decoration:none;">Logout</a>`
      : `<a href="/login" style="color:#c9d1d9;text-decoration:none;">Login</a>
         <a href="/signup" style="color:#388bfd;text-decoration:none;">Sign up</a>`
    }
  </nav>`;

function page(title, body, user = null) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — SocialConnect</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#0d1117;color:#c9d1d9;min-height:100vh}
    .wrap{max-width:700px;margin:40px auto;padding:0 16px}
    .card{background:#161b22;border:1px solid #30363d;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    h2{font-size:1.1em;margin:0 0 12px}
    input,select{display:block;width:100%;padding:8px 10px;background:#0d1117;border:1px solid #30363d;
      color:#c9d1d9;border-radius:4px;margin-bottom:10px;box-sizing:border-box;font-size:0.95em}
    input:focus,select:focus{outline:none;border-color:#388bfd}
    button,.btn{padding:8px 18px;background:#21262d;border:1px solid #30363d;color:#c9d1d9;
      cursor:pointer;border-radius:4px;font-size:0.9em;text-decoration:none;display:inline-block}
    button.primary,.btn.primary{background:#238636;border-color:#2ea043;color:#fff}
    button.danger,.btn.danger{background:#da3633;border-color:#f85149;color:#fff}
    button.google,.btn.google{background:#4285F4;border-color:#4285F4;color:#fff}
    a{color:#388bfd;text-decoration:none} a:hover{text-decoration:underline}
    .flag{background:#0f2d1a;border:1px solid #2ea043;border-radius:6px;padding:14px;
      font-family:monospace;font-size:0.95em;color:#3fb950;margin:12px 0}
    .step{background:#161b22;border-left:3px solid #388bfd;padding:10px 14px;margin:8px 0;font-size:0.9em}
    .hint{background:#1c2128;border:1px solid #30363d;border-radius:4px;padding:8px 12px;
      font-size:0.85em;color:#8b949e;margin-top:10px}
    .error{color:#f85149;font-size:0.9em;margin:6px 0}
    .success{color:#3fb950;font-size:0.9em;margin:6px 0}
    .tag{display:inline-block;padding:2px 8px;border-radius:12px;font-size:0.75em;font-weight:600}
    .tag.admin{background:#1f3a1f;color:#3fb950}
    .tag.user{background:#1c2128;color:#8b949e}
    .tag.superadmin{background:#2d1a0f;color:#f0883e}
    pre{background:#0d1117;border:1px solid #30363d;padding:12px;border-radius:4px;
      overflow-x:auto;font-size:0.85em;line-height:1.5}
    table{width:100%;border-collapse:collapse;font-size:0.9em}
    th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #30363d}
    th{color:#8b949e;font-weight:600}
  </style>
  </head><body>
  ${NAV(user)}
  <div class="wrap">${body}</div>
  </body></html>`;
}

// ─── Routes ───────────────────────────────────────────────────────────────────

// Homepage
app.get('/', (req, res) => {
  const user = sessionUser(req);
  if (user) return res.redirect('/feed');
  res.send(page('Welcome', `
    <div class="card" style="text-align:center;padding:48px 24px">
      <h1 style="font-size:2em;margin-bottom:8px">SocialConnect</h1>
      <p style="color:#8b949e;margin-bottom:24px">Connect with the people who matter.</p>
      <a href="/signup" class="btn primary" style="margin-right:10px">Get started</a>
      <a href="/login" class="btn">Sign in</a>
    </div>
    <div class="card">
      <h2>🔍 Hacker Note</h2>
      <p style="color:#8b949e;font-size:0.9em;margin:0">
        This is a boss app — a realistic platform with multiple chained auth vulnerabilities.
        Work through them in order. The path starts at the login page.<br><br>
        Hint: there are at least <strong style="color:#c9d1d9">4 distinct bugs</strong> to exploit,
        and you need all of them for a full takeover. Check the README for the scenario.
      </p>
    </div>
  `));
});

// Login page
app.get('/login', (req, res) => {
  const next = req.query.next || '/feed';
  res.send(page('Login', `
    <div class="card">
      <h1>Sign in</h1>
      <form method="POST" action="/login">
        <input type="hidden" name="next" value="${next}">
        <label style="font-size:0.85em;color:#8b949e">Username</label>
        <input type="text" name="username" autocomplete="username">
        <label style="font-size:0.85em;color:#8b949e">Password</label>
        <input type="password" name="password" autocomplete="current-password">
        <button class="primary" style="width:100%">Sign in</button>
      </form>
      <p style="margin:16px 0 8px;text-align:center;color:#8b949e;font-size:0.85em">or</p>
      <a href="/oauth/start?provider=google" class="btn google" style="width:100%;text-align:center;display:block;">
        Sign in with Google
      </a>
    </div>
    <p style="text-align:center;font-size:0.85em;color:#8b949e">
      No account? <a href="/signup">Sign up</a>
    </p>
  `));
});

// 🚨 [A] + [B] Vulnerable login — user enumeration + SQLi
app.post('/login', (req, res) => {
  const { username = '', password = '', next = '/feed' } = req.body;

  // 🚨 [B] Raw string concatenation = SQLi
  const query = `SELECT * FROM users WHERE username = '${username}' AND password = '${password}'`;
  console.log('[SQL]', query);

  let result;
  try {
    result = db.exec(query);
  } catch (err) {
    // 🚨 Verbose SQL errors leaked to client
    return res.status(400).send(page('Error', `
      <div class="card">
        <h1>Login Error</h1>
        <pre>${err.message}</pre>
        <a href="/login">Back</a>
      </div>
    `));
  }

  if (result.length && result[0].values.length) {
    const cols = result[0].columns;
    const row  = Object.fromEntries(cols.map((c,i) => [c, result[0].values[0][i]]));
    const sid  = newSession(row.username);
    res.cookie('sc_session', sid, { httpOnly: false });
    return res.redirect(next || '/feed');
  }

  // 🚨 [A] Different messages leak whether the username exists
  const userExists = queryUser(username);
  const errMsg = userExists
    ? 'Incorrect password. <a href="/login">Try again</a>'
    : 'No account found with that username. <a href="/login">Try again</a>';

  res.status(401).send(page('Login Failed', `
    <div class="card">
      <h1>Sign in</h1>
      <p class="error">${errMsg}</p>
      <a href="/login" class="btn">Back</a>
    </div>
  `));
});

// Logout
app.get('/logout', (req, res) => {
  const sid = req.cookies.sc_session;
  if (sid) delete sessions[sid];
  res.clearCookie('sc_session');
  res.redirect('/');
});

// Signup page
app.get('/signup', (req, res) => {
  res.send(page('Sign up', `
    <div class="card">
      <h1>Create account</h1>
      <p style="color:#8b949e;font-size:0.85em;margin-bottom:16px">
        The UI form — or use the JSON API at <code>POST /api/signup</code> directly.
      </p>
      <form method="POST" action="/api/signup-form">
        <label style="font-size:0.85em;color:#8b949e">Username</label>
        <input type="text" name="username">
        <label style="font-size:0.85em;color:#8b949e">Email</label>
        <input type="email" name="email">
        <label style="font-size:0.85em;color:#8b949e">Password</label>
        <input type="password" name="password">
        <button class="primary" style="width:100%">Create account</button>
      </form>
    </div>
  `));
});

// 🚨 [C] Mass assignment — JSON signup API
app.post('/api/signup', (req, res) => {
  const body = req.body || {};
  if (!body.username || !body.password || !body.email) {
    return res.status(400).json({ error: 'username, email and password are required' });
  }
  try {
    // 🚨 Role default placed first, but spread allows client to override it
    const u = { role: 'user', ...body };
    db.run(
      `INSERT INTO users (username, email, password, role) VALUES (?, ?, ?, ?)`,
      [u.username, u.email, u.password, u.role]
    );
    const sid = newSession(u.username);
    res.cookie('sc_session', sid, { httpOnly: false });
    return res.json({ message: 'account created', user: { username: u.username, role: u.role } });
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(409).json({ error: 'username already taken' });
    return res.status(500).json({ error: err.message });
  }
});

// HTML form signup (safe wrapper — doesn't have the mass assignment; the JSON API does)
app.post('/api/signup-form', (req, res) => {
  const { username, email, password } = req.body || {};
  if (!username || !email || !password) return res.redirect('/signup');
  try {
    db.run(
      `INSERT INTO users (username, email, password, role) VALUES (?, ?, ?, 'user')`,
      [username, email, password]
    );
    const sid = newSession(username);
    res.cookie('sc_session', sid, { httpOnly: false });
    res.redirect('/feed');
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.send(page('Sign up', `<div class="card"><p class="error">Username already taken.</p><a href="/signup">Back</a></div>`));
    }
    res.status(500).send(page('Error', `<div class="card"><pre>${err.message}</pre></div>`));
  }
});

// Feed (requires auth)
app.get('/feed', requireAuth, (req, res) => {
  const user = sessionUser(req);
  const row  = queryUser(user);
  const jwt  = signJwt({ username: user, role: row.role, iat: Math.floor(Date.now()/1000) });

  const posts = [
    { user: 'sarah_dev',  text: 'Just shipped a new feature 🚀 The API redesign was totally worth it.',       ts: '2h ago' },
    { user: 'mklein',     text: 'Anyone else think the new dashboard is way cleaner? Big fan.',               ts: '4h ago' },
    { user: 'jdoe',       text: "Hot take: static sites are underrated. When you don't need a backend, WHY.", ts: '6h ago' },
    { user: 'sarah_dev',  text: 'Reminder: all API tokens rotate at midnight. Check your CI pipelines.',      ts: '1d ago' },
  ];

  const feed = posts.map(p => `
    <div class="card" style="padding:16px">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
        <div style="width:32px;height:32px;border-radius:50%;background:#21262d;
          display:flex;align-items:center;justify-content:center;font-size:0.85em;color:#8b949e">
          ${p.user[0].toUpperCase()}
        </div>
        <strong style="font-size:0.9em">${p.user}</strong>
        <span style="color:#8b949e;font-size:0.8em;margin-left:auto">${p.ts}</span>
      </div>
      <p style="margin:0;font-size:0.9em">${p.text}</p>
    </div>
  `).join('');

  res.send(page('Feed', `
    <div class="card" style="padding:12px 16px;display:flex;align-items:center;gap:12px">
      <div style="width:36px;height:36px;border-radius:50%;background:#21262d;
        display:flex;align-items:center;justify-content:center;color:#8b949e">
        ${user[0].toUpperCase()}
      </div>
      <div>
        <strong>${user}</strong>
        <span class="tag ${row.role}" style="margin-left:8px">${row.role}</span>
        ${row.role === 'admin' ? '<a href="/admin" style="margin-left:12px;font-size:0.8em">Admin panel →</a>' : ''}
      </div>
      <div style="margin-left:auto">
        <a href="/settings" class="btn" style="font-size:0.8em">Settings</a>
      </div>
    </div>
    ${feed}
  `, user));
});

// Settings (auth) — shows the user's JWT so they can grab and inspect it
app.get('/settings', requireAuth, (req, res) => {
  const user = sessionUser(req);
  const row  = queryUser(user);
  const jwt  = signJwt({ username: user, role: row.role, iat: Math.floor(Date.now()/1000) });

  res.send(page('Settings', `
    <div class="card">
      <h1>Account settings</h1>
      <p><strong>Username:</strong> ${row.username}</p>
      <p><strong>Email:</strong> ${row.email}</p>
      <p><strong>Role:</strong> <span class="tag ${row.role}">${row.role}</span></p>
    </div>
    <div class="card">
      <h2>🔑 API Token</h2>
      <p style="font-size:0.85em;color:#8b949e;margin-bottom:10px">
        Use this JWT to authenticate API requests.
      </p>
      <pre style="word-break:break-all">${jwt}</pre>
      <p style="font-size:0.8em;color:#8b949e;margin-top:8px">
        Token is signed with HS256. Treat it like a password.
      </p>
    </div>
    <div class="card">
      <h2>🔗 Connected Accounts</h2>
      <p style="font-size:0.85em;color:#8b949e;margin-bottom:12px">
        ${row.google_id
          ? `Connected: <strong>${row.google_id}</strong>`
          : 'No connected accounts.'
        }
      </p>
      <a href="/oauth/start?provider=google" class="btn google">Connect Google account</a>
    </div>
  `, user));
});

// Admin panel (role=admin required)
app.get('/admin', requireAdmin, (req, res) => {
  const user = sessionUser(req);
  const result = db.exec('SELECT id, username, email, role, google_id FROM users');
  const rows   = result.length ? result[0].values : [];
  const cols   = result.length ? result[0].columns : [];

  const tableRows = rows.map(r => `
    <tr>
      ${r.map((v,i) => `<td>${v ?? '<em style="color:#8b949e">null</em>'}</td>`).join('')}
    </tr>
  `).join('');

  res.send(page('Admin', `
    <div class="flag">
      🚩 STAGE 2 FLAG: SC{sqli_mass_assign_got_admin_access_stage2}
    </div>
    <div class="card">
      <h1>Admin Panel</h1>
      <p style="color:#8b949e;font-size:0.85em">
        You have admin access. But there's a higher level — check the
        <a href="/api/token">/api/token</a> endpoint, then see if you
        can reach <a href="/superadmin">/superadmin</a>.
      </p>
    </div>
    <div class="card">
      <h2>Users</h2>
      <table>
        <tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr>
        ${tableRows}
      </table>
    </div>
    <div class="card">
      <h2>App Statistics</h2>
      <p>Total users: ${rows.length}</p>
      <p>Platform version: 2.4.1</p>
      <p>JWT algorithm: HS256</p>
    </div>
  `, user));
});

// API token info endpoint — confirms JWT details for the cracking phase
app.get('/api/token', requireAuth, (req, res) => {
  const user = sessionUser(req);
  const row  = queryUser(user);
  const jwt  = signJwt({ username: user, role: row.role, iat: Math.floor(Date.now()/1000) });
  res.json({
    token: jwt,
    algorithm: 'HS256',
    note: 'Use this token as Authorization: Bearer <token> on protected API endpoints.',
  });
});

// Superadmin — requires JWT with role=superadmin in Authorization: Bearer header
// (not tied to session — this is what the JWT forgery is for)
app.get('/superadmin', (req, res) => {
  const bearer = (req.headers.authorization || '').replace('Bearer ', '').trim();
  const payload = verifyJwt(bearer);

  if (!payload || payload.role !== 'superadmin') {
    return res.status(403).send(page('Forbidden', `
      <div class="card">
        <h1>Superadmin Panel</h1>
        <p class="error">
          This endpoint requires a JWT with <code>role: "superadmin"</code>
          in the <code>Authorization: Bearer</code> header.
        </p>
        <p style="font-size:0.85em;color:#8b949e">
          Hint: get a token from <a href="/api/token">/api/token</a>,
          crack the signing secret, then forge a new one.
        </p>
      </div>
    `));
  }

  res.send(page('Superadmin', `
    <div class="flag">
      🚩 STAGE 3 FLAG: SC{jwt_secret_cracked_superadmin_forged_stage3}
    </div>
    <div class="card">
      <h1>⚡ Superadmin Panel</h1>
      <p class="success">JWT verified — role: superadmin ✓</p>
    </div>
    <div class="card">
      <h2>🗝️ Platform Secrets</h2>
      <pre>DB_HOST=db.internal.socialconnect.local
DB_PASS=7c4a8d09ca3762af61e59520943dc26494f8941b
STRIPE_SECRET=sk_live_4eC39HqLyjWDarjtT1zdp7dc
INTERNAL_API_KEY=sc-internal-9f2b3d4e5a6c7b8d
JWT_SECRET=sc2024!</pre>
      <p style="font-size:0.8em;color:#8b949e;margin-top:8px">
        One more step for full persistence — link your identity via OAuth (Settings page),
        but intercept the flow first.
      </p>
    </div>
  `));
});

// ─── OAuth "Link Google Account" ───────────────────────────────────────────────

// Start the link flow
app.get('/oauth/start', requireAuth, (req, res) => {
  // 🚨 [E] No state parameter generated or stored
  const callbackUri = `http://localhost:${PORT}/oauth/callback`;
  res.redirect(`/oauth/provider?redirect_uri=${encodeURIComponent(callbackUri)}&prompt=consent`);
});

// Simulated Google OAuth provider
app.get('/oauth/provider', (req, res) => {
  const { redirect_uri, prompt } = req.query;
  res.send(page('Google Sign-in (Simulated)', `
    <div class="card" style="max-width:380px;margin:40px auto">
      <h1 style="font-size:1.2em">Choose an account</h1>
      <p style="color:#8b949e;font-size:0.85em;margin-bottom:16px">to continue to SocialConnect</p>
      <a href="${redirect_uri}?code=GOOGLE_CODE_attacker&google_id=attacker@gmail.com" class="card"
        style="display:block;text-decoration:none;color:inherit;padding:12px;margin-bottom:8px;cursor:pointer">
        <strong>attacker@gmail.com</strong>
        <div style="font-size:0.8em;color:#8b949e">Google Account</div>
      </a>
      <a href="${redirect_uri}?code=GOOGLE_CODE_admin&google_id=admin@socialconnect.local" class="card"
        style="display:block;text-decoration:none;color:inherit;padding:12px;cursor:pointer">
        <strong>admin@socialconnect.local</strong>
        <div style="font-size:0.8em;color:#8b949e">Google Workspace</div>
      </a>
    </div>
  `));
});

// 🚨 [E] OAuth callback — no state check, links google_id to whatever session is present
app.get('/oauth/callback', (req, res) => {
  const { code, google_id } = req.query;
  if (!code) return res.status(400).send('Missing code.');

  const sid = req.cookies.sc_session;
  const username = sid && sessions[sid];

  if (!username) {
    // No session — this is a "login via Google" path
    // Find account by google_id
    const stmt = db.prepare("SELECT * FROM users WHERE google_id = ?");
    stmt.bind([google_id]); let row = null;
    if (stmt.step()) row = stmt.getAsObject();
    stmt.free();

    if (!row) return res.status(401).send(page('Error', `
      <div class="card"><p class="error">No account linked to ${google_id}.</p><a href="/login">Back</a></div>
    `));

    const newSid = newSession(row.username);
    res.cookie('sc_session', newSid, { httpOnly: false });

    const isAdmin = row.role === 'admin';
    return res.send(page('Signed in', `
      <div class="card">
        <h1>Signed in as ${row.username}</h1>
        ${isAdmin ? `<div class="flag">
          🚩 FINAL FLAG: SC{full_chain_complete_oauth_csrf_persistence_gg}
          <br><br>
          You logged into the admin account via Google — using an identity
          YOU linked via the OAuth CSRF, bypassing any future password change.
          That's a full account takeover with persistent access.
        </div>` : ''}
        <a href="/feed" class="btn primary">Continue</a>
      </div>
    `));
  }

  // Has session — link this Google identity to the current account
  db.run("UPDATE users SET google_id = ? WHERE username = ?", [google_id, username]);

  res.send(page('Account linked', `
    <div class="card">
      <h1>Google account linked</h1>
      <p class="success">✓ ${google_id} is now linked to your account.</p>
      <p style="color:#8b949e;font-size:0.85em">
        You can now sign in using either your password or this Google account.
      </p>
      <a href="/settings" class="btn">Back to settings</a>
    </div>
  `, username));
});

// "Login with Google" (no session — for the CSRF attack path)
app.get('/oauth/start-login', (req, res) => {
  // 🚨 [E] No state parameter — callback uses whatever session cookie arrives
  const callbackUri = `http://localhost:${PORT}/oauth/callback`;
  res.redirect(`/oauth/provider?redirect_uri=${encodeURIComponent(callbackUri)}`);
});

// ─── API: flag status (for solving verification) ───────────────────────────────
app.get('/api/chain-status', requireAuth, (req, res) => {
  const user = sessionUser(req);
  const row  = queryUser(user);
  res.json({
    logged_in_as: user,
    role: row.role,
    google_linked: row.google_id || null,
    stage1_complete: true,
    stage2_complete: row.role === 'admin',
    stage3_hint: 'GET /superadmin with Authorization: Bearer <forged superadmin JWT>',
    stage4_hint: 'Use the OAuth CSRF to link your own Google identity to the admin account',
  });
});

// ─── Start ────────────────────────────────────────────────────────────────────
initDb().then(() => {
  app.listen(PORT, HOST, () => {
    console.log(`\n[SocialConnect] Boss app running at http://${HOST}:${PORT}`);
    console.log('[SocialConnect] Visit http://localhost:' + PORT + ' to begin.\n');
  });
}).catch(err => { console.error(err); process.exit(1); });
