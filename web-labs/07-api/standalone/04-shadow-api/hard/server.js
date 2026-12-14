/**
 * web-labs :: 07-api :: Shadow / Legacy API (Improper Inventory Management) — Hard
 *
 * The obviously-named debug endpoint is gone. The shadow surface this
 * time isn't guessable at all — it's a pre-launch "v0" API mounted at
 * an unpredictable internal path, with no auth. The only way to find
 * out it exists is a leftover OpenAPI spec file, still served from a
 * conventional documentation path, that documents it.
 *
 * 🚨 VULNERABLE: GET /openapi-v0.json (a real, well-known convention
 * for API docs) reveals the existence and exact path of
 * /api/internal/v0/users/:id — an unauthenticated, undocumented-
 * everywhere-else endpoint.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 15303;
const HOST = process.env.HOST || '0.0.0.0';

const users = [
  { id: 1, username: 'victim', email: 'victim@corp.example', internalNotes: 'FLAG{shadow_api_hard_ok}' },
];
let nextUserId = 2;
const tokens = {};

const OPENAPI_V0_SPEC = {
  openapi: '3.0.0',
  info: { title: 'InventorySystem Internal API', version: '0.1.0-prelaunch' },
  paths: {
    '/api/internal/v0/users/{id}': {
      get: {
        summary: 'Pre-launch internal user lookup (no auth — internal network only at launch time)',
        parameters: [{ name: 'id', in: 'path', required: true }],
      },
    },
  },
};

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
    <h1>📦 InventorySystem — Shadow API (Hard)</h1>
    <p>GET /api/v2/users/:id — the only documented, current endpoint.</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  const id = nextUserId++;
  users.push({ id, username, email: `${username}@corp.example`, internalNotes: '' });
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

app.get('/api/v2/users/:id', auth, (req, res) => {
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json({ id: user.id, username: user.username, email: user.email });
});

// A leftover, never-removed API spec document — standard practice to
// publish one, forgotten to update or remove when "v0" was retired.
app.get('/openapi-v0.json', (req, res) => {
  res.json(OPENAPI_V0_SPEC);
});

// 🚨 VULNERABLE — only discoverable via the spec above; no auth at all.
app.get('/api/internal/v0/users/:id', (req, res) => {
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json(user);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[InventorySystem] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[InventorySystem] Visit http://localhost:' + PORT + ' to begin.\n');
});
