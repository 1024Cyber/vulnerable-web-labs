/**
 * web-labs :: 07-api :: Parameter Type Confusion (Prototype Pollution) — Medium
 *
 * SettingsAPI now skips the key `__proto__` while merging. Every plain
 * object also has an inherited `constructor` property pointing at the
 * real `Object` function — and `Object.prototype` is reachable through
 * it too: `obj.constructor.prototype === Object.prototype`.
 *
 * 🚨 VULNERABLE: the merge function only checks the single key name
 * `__proto__`; walking there through `constructor.prototype` instead
 * reaches the exact same shared prototype.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 15502;
const HOST = process.env.HOST || '0.0.0.0';

// 🚨 VULNERABLE — blocks `__proto__` only.
function merge(target, source) {
  for (const key in source) {
    if (key === '__proto__') continue;
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      if (!target[key]) target[key] = {};
      merge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}

const settingsStore = {};

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>⚙️ SettingsAPI — Prototype Pollution (Medium)</h1>
    <p>POST /api/settings {"theme":"dark", ...} — "__proto__" is skipped now.</p>
  </body></html>`);
});

app.post('/api/settings', (req, res) => {
  merge(settingsStore, req.body || {});
  res.json({ status: 'saved' });
});

app.get('/api/admin/check', (req, res) => {
  const freshUser = {};
  if (freshUser.isAdmin) {
    return res.json({ admin: true, flag: 'FLAG{proto_pollution_medium_ok}' });
  }
  res.json({ admin: false });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[SettingsAPI] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[SettingsAPI] Visit http://localhost:' + PORT + ' to begin.\n');
});
