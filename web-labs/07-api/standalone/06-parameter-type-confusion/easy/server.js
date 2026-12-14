/**
 * web-labs :: 07-api :: Parameter Type Confusion (Prototype Pollution) — Easy
 *
 * SettingsAPI lets a user update their preferences by deep-merging
 * whatever JSON object they send into a settings store. A plain
 * JavaScript object isn't just its own keys — `__proto__` is a special
 * accessor that, when assigned through, reaches straight into
 * Object.prototype, shared by every plain object in the whole process.
 *
 * 🚨 VULNERABLE: the merge function never checks for `__proto__` as a
 * key — polluting it here affects EVERY plain object the app creates
 * afterward, including brand-new ones that were never near this request.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 15501;
const HOST = process.env.HOST || '0.0.0.0';

// 🚨 VULNERABLE — no key filtering at all.
function merge(target, source) {
  for (const key in source) {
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
    <h1>⚙️ SettingsAPI — Prototype Pollution (Easy)</h1>
    <p>POST /api/settings {"theme":"dark", ...} — merges your JSON into your settings.</p>
    <p>GET /api/admin/check — a brand-new, unrelated object's admin check.</p>
  </body></html>`);
});

app.post('/api/settings', (req, res) => {
  merge(settingsStore, req.body || {});
  res.json({ status: 'saved' });
});

// A fresh, completely unrelated plain object — created fresh on every
// request, never touched by /api/settings directly.
app.get('/api/admin/check', (req, res) => {
  const freshUser = {};
  if (freshUser.isAdmin) {
    return res.json({ admin: true, flag: 'FLAG{proto_pollution_easy_ok}' });
  }
  res.json({ admin: false });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[SettingsAPI] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[SettingsAPI] Visit http://localhost:' + PORT + ' to begin.\n');
});
