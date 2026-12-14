/**
 * web-labs :: 07-api :: Shadow / Legacy API (Improper Inventory Management) — Medium
 *
 * The debug endpoint now requires an API key — someone noticed it was
 * wide open. The key itself is a hardcoded value that was also left
 * sitting in a leftover internal notes file, served statically from
 * the same leftover-artifacts carelessness that left the endpoint
 * mounted in the first place.
 *
 * 🚨 VULNERABLE: GET /internal-notes.txt (also never removed) documents
 * the "temporary" debug key, which was never rotated.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 15302;
const HOST = process.env.HOST || '0.0.0.0';

const DEBUG_KEY = 'debug123';
fs.writeFileSync(
  path.join(__dirname, 'internal-notes.txt'),
  `TODO before launch:\n- remove /api/debug/users (temporary key: ${DEBUG_KEY})\n- rotate staging DB creds\n- update onboarding doc\n`
);

const users = [
  { id: 1, username: 'victim', email: 'victim@corp.example', internalNotes: 'FLAG{shadow_api_medium_ok}' },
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
  next();
}

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>📦 InventorySystem — Shadow API (Medium)</h1>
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

// Also never removed — static file serving for a leftover doc.
app.get('/internal-notes.txt', (req, res) => {
  res.sendFile(path.join(__dirname, 'internal-notes.txt'));
});

// 🚨 VULNERABLE — "secured" with a hardcoded key that's documented in
// a file sitting right next to it, equally forgotten.
app.get('/api/debug/users', (req, res) => {
  if (req.headers['x-debug-key'] !== DEBUG_KEY) {
    return res.status(403).json({ error: 'invalid debug key' });
  }
  res.json({ users });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[InventorySystem] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[InventorySystem] Visit http://localhost:' + PORT + ' to begin.\n');
});
