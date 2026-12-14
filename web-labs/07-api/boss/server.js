/**
 * web-labs :: 07-api :: VendorAPI (Boss App)
 *
 * VendorAPI manages vendor accounts and an internal ops-bot service
 * account. Three API security techniques chain together, each stage
 * unlocked by something the previous stage leaked:
 *
 *   Stage 1 (Excessive Data Exposure)   -> a public profile lookup
 *     leaks the ops-bot's internal API key
 *       -> Stage 2 (BFLA via a trusted-header
 *                   pattern with no real
 *                   gateway in front of it)   -> the leaked key unlocks
 *          a privileged update endpoint
 *            -> Stage 3 (Mass Assignment)     -> that endpoint has no
 *               field restriction at all, letting the attacker
 *               promote their OWN account to admin
 *
 * Build conventions: 🚨 marks each vulnerable spot. DO NOT deploy this
 * anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 15000;
const HOST = process.env.HOST || '0.0.0.0';

const OPS_API_KEY = 'ops_' + crypto.randomBytes(10).toString('hex');

const users = [
  { id: 1, username: 'ops-bot', role: 'service', internalApiKey: OPS_API_KEY },
];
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
  req.user = users.find((u) => u.id === userId);
  next();
}

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>VendorAPI</title>
  <style>body{font-family:'Segoe UI',system-ui,sans-serif;background:#141a1f;color:#dfe8ee;max-width:760px;margin:40px auto;padding:0 16px}
  .card{background:#1d262e;border:1px solid #2e3c47;border-radius:8px;padding:24px;margin-bottom:16px}</style>
  </head><body>
    <div class="card" style="text-align:center;padding:48px 24px">
      <h1>🏪 VendorAPI</h1>
      <p style="color:#8ea3ae">Vendor account management with an internal ops-bot service account.</p>
    </div>
    <div class="card">
      <h1>🔍 Hacker Note</h1>
      <p style="color:#8ea3ae;font-size:0.9em;margin:0">
        Three API security techniques chain here: a public profile lookup
        over-shares an internal key, that key unlocks a privileged update
        endpoint gated only by a trusted (but unenforced) header, and that
        endpoint has zero field restriction — letting you promote yourself
        directly. See README.md.
      </p>
    </div>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  const id = nextUserId++;
  users.push({ id, username, role: 'user' });
  res.json({ status: 'registered', id });
});

app.post('/login', (req, res) => {
  const { username } = req.body || {};
  const user = users.find((u) => u.username === username);
  if (!user) return res.status(401).json({ error: 'invalid credentials' });
  const token = crypto.randomBytes(16).toString('hex');
  tokens[token] = user.id;
  res.json({ status: 'ok', token, userId: user.id });
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 1 — Excessive Data Exposure → leak the ops-bot's internal API key
// ═══════════════════════════════════════════════════════════════════════════

// 🚨 VULNERABLE — a public-ish profile lookup (any authenticated user,
// any id) returns the FULL internal record, including fields the UI
// never displays.
app.get('/api/profile/:id', auth, (req, res) => {
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json(user); // 🚨 includes internalApiKey — only username/role are ever shown in the UI
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 2 — BFLA via a trusted-header pattern with no real gateway
// (requires the Stage 1 key) + STAGE 3 — Mass Assignment, same endpoint
// ═══════════════════════════════════════════════════════════════════════════

// 🚨 VULNERABLE (BFLA) — `X-Ops-Key` is meant to be verified by an
// internal gateway that doesn't exist in this deployment; the app just
// trusts whatever key the client presents directly.
//
// 🚨 VULNERABLE (Mass Assignment) — once past that gate, EVERY field in
// the request body is copied onto the target user with no restriction
// at all, including `role`.
app.put('/api/users/:id', auth, (req, res) => {
  if (req.headers['x-ops-key'] !== OPS_API_KEY) {
    return res.status(403).json({ error: 'ops key required' });
  }
  const target = users.find((u) => u.id === Number(req.params.id));
  if (!target) return res.status(404).json({ error: 'not found' });
  Object.assign(target, req.body || {});
  res.json({ status: 'updated', user: target });
});

app.get('/api/admin/flag', auth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'admin role required' });
  res.json({ flag: 'VAB{excessive_exposure_bfla_trusted_header_mass_assignment_chain}' });
});

app.get('/api/chain-status', (req, res) => {
  res.json({
    stage1_hint: 'GET /api/profile/1 (any valid token) leaks ops-bot\'s internalApiKey.',
    stage2_3_hint: 'PUT /api/users/<your own id> with header X-Ops-Key: <leaked key> and body {"role":"admin"} — no field restriction at all once past the header check.',
    final_hint: 'GET /api/admin/flag with your own (now-admin) token.',
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[VendorAPI] Boss app running at http://${HOST}:${PORT}`);
  console.log('[VendorAPI] Visit http://localhost:' + PORT + ' to begin.\n');
});
