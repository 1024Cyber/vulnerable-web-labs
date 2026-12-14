/**
 * web-labs :: 05-idor :: ClientPortal (Boss App)
 *
 * ClientPortal is a B2B vendor platform with three tiers of secrets:
 * customer profiles, staff support tickets, and an admin vault. Three
 * IDOR techniques from this category chain together into a full
 * compromise, each stage unlocked by something the previous one leaked
 * (a secret, not a permission grant — you can't reach stage 2 or 3
 * without first discovering what to ask for):
 *
 *   Stage 1 (basic IDOR, zero ownership check)      -> leak a staff
 *     escalation code sitting in a staff profile
 *       -> Stage 2 (same resource, weaker check on a
 *                   different HTTP method)            -> leak the admin
 *          vault's coordinates (vaultId + recordId) from a staff ticket
 *            -> Stage 3 (nested resource IDOR, missing
 *                        record<->vault relationship
 *                        check)                        -> read the
 *               admin's actual vault record through your OWN
 *               (unrelated, legitimately-owned) vault
 *
 * Build conventions: 🚨 marks each vulnerable spot. DO NOT deploy this
 * anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13000;
const HOST = process.env.HOST || '0.0.0.0';

const STAFF_ESCALATION_CODE = crypto.randomBytes(10).toString('hex');

const profiles = [
  { id: 1, username: 'staff_mia', role: 'staff', bio: 'Internal staff account — tier 2 support.', escalationCode: STAFF_ESCALATION_CODE },
];
let nextUserId = 2;

const tickets = [
  { id: 1, title: 'Vault Access Request — Q4 Audit', content: `Approved. Coordinates: vaultId=999, recordId=500.` },
];

const vaults = [
  { id: 999, ownerId: -1, name: 'Master Vault' }, // owned by a sentinel id no real user can ever hold
];
const records = [
  { id: 500, vaultId: 999, content: 'CPB{basic_idor_leaked_secret_method_bypass_nested_vault_chain}' },
];

const tokens = {}; // token -> userId

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const t = header.startsWith('Bearer ') ? header.slice(7) : null;
  const userId = t && tokens[t];
  if (!userId) return res.status(401).json({ error: 'missing or invalid token' });
  req.userId = userId;
  req.profile = profiles.find((p) => p.id === userId);
  next();
}

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>ClientPortal</title>
  <style>body{font-family:'Segoe UI',system-ui,sans-serif;background:#141a1f;color:#dfe8ee;max-width:760px;margin:40px auto;padding:0 16px}
  .card{background:#1d262e;border:1px solid #2e3c47;border-radius:8px;padding:24px;margin-bottom:16px}</style>
  </head><body>
    <div class="card" style="text-align:center;padding:48px 24px">
      <h1>🏢 ClientPortal</h1>
      <p style="color:#8ea3ae">Vendor account management. Register, then explore your profile.</p>
    </div>
    <div class="card">
      <h1>🔍 Hacker Note</h1>
      <p style="color:#8ea3ae;font-size:0.9em;margin:0">
        Three IDOR techniques chain together here: a basic ownership-check
        gap leaks a secret, a second endpoint on the same resource checks
        that secret instead of your actual role, and a final nested-resource
        gap lets you read a record through a vault you don't actually need
        to own — as long as you know its id. See README.md.
      </p>
    </div>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  if (profiles.some((p) => p.username === username)) return res.status(409).json({ error: 'username taken' });
  const id = nextUserId++;
  profiles.push({ id, username, password, role: 'customer', bio: '' });
  vaults.push({ id: 100 + id, ownerId: id, name: `${username}'s Vault` });
  res.json({ status: 'registered', id, yourVaultId: 100 + id });
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = profiles.find((p) => p.username === username && p.password === password);
  if (!user) return res.status(401).json({ error: 'invalid credentials' });
  const token = crypto.randomBytes(16).toString('hex');
  tokens[token] = user.id;
  res.json({ status: 'ok', token, userId: user.id });
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 1 — Basic IDOR → leak the staff escalation code
// ═══════════════════════════════════════════════════════════════════════════

// 🚨 VULNERABLE — any authenticated user, any profile id, no ownership check.
app.get('/api/profile/:id', auth, (req, res) => {
  const profile = profiles.find((p) => p.id === Number(req.params.id));
  if (!profile) return res.status(404).json({ error: 'not found' });
  const { password, ...safe } = profile;
  res.json(safe);
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 2 — Same resource, two HTTP methods, two different (and unequal)
// checks → leak the admin vault's coordinates
// Requires the Stage 1 escalation code.
// ═══════════════════════════════════════════════════════════════════════════

// ✅ properly checks the AUTHENTICATED SESSION's role
app.get('/api/staff/tickets/:id', auth, (req, res) => {
  if (!req.profile || (req.profile.role !== 'staff' && req.profile.role !== 'admin')) {
    return res.status(403).json({ error: 'forbidden' });
  }
  const ticket = tickets.find((t) => t.id === Number(req.params.id));
  if (!ticket) return res.status(404).json({ error: 'not found' });
  res.json(ticket);
});

// 🚨 VULNERABLE — written against an older pattern, before session roles
// existed: checks a client-presented escalation-code HEADER instead of
// the session's actual role. Anyone holding a leaked code passes.
app.delete('/api/staff/tickets/:id', auth, (req, res) => {
  const providedCode = req.headers['x-escalation-code'];
  const validCode = profiles.some((p) => p.escalationCode && p.escalationCode === providedCode);
  if (!validCode) return res.status(403).json({ error: 'forbidden' });

  const idx = tickets.findIndex((t) => t.id === Number(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'not found' });
  const deleted = tickets.splice(idx, 1)[0];
  res.json({ status: 'deleted', deleted });
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 3 — Nested Resource IDOR → read the admin's vault record
// Requires the vaultId + recordId leaked from Stage 2.
// ═══════════════════════════════════════════════════════════════════════════

// 🚨 VULNERABLE — checks that you own the VAULT in the URL, then fetches
// the record by id ALONE, never confirming it's actually a member of
// that vault.
app.get('/api/vaults/:vaultId/records/:recordId', auth, (req, res) => {
  const vaultId = Number(req.params.vaultId);
  const vault = vaults.find((v) => v.id === vaultId);
  if (!vault || vault.ownerId !== req.userId) return res.status(403).json({ error: 'forbidden' });

  const record = records.find((r) => r.id === Number(req.params.recordId));
  if (!record) return res.status(404).json({ error: 'not found' });
  res.json(record);
});

app.get('/api/chain-status', (req, res) => {
  res.json({
    stage1_hint: 'GET /api/profile/1 with any valid token leaks staff_mia\'s escalationCode.',
    stage2_hint: 'DELETE /api/staff/tickets/1 with header X-Escalation-Code: <leaked code> (any valid token also required) leaks vaultId/recordId.',
    stage3_hint: 'Register to get your own vaultId, then GET /api/vaults/<your vaultId>/records/500 to read the admin record through your own, unrelated vault.',
    flag_lives_in: 'the record returned by Stage 3',
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ClientPortal] Boss app running at http://${HOST}:${PORT}`);
  console.log('[ClientPortal] Visit http://localhost:' + PORT + ' to begin.\n');
});
