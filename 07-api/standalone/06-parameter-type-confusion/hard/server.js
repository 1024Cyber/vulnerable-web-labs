/**
 * web-labs :: 07-api :: Parameter Type Confusion (Prototype Pollution) — Hard
 *
 * SettingsAPI's main merge function now blocks `__proto__`,
 * `constructor`, AND `prototype` at every level of recursion —
 * genuinely closing both earlier tricks. A newer "bulk import
 * settings" feature, meant for migrating a user's preferences from
 * another device, reuses an OLDER version of the merge function that
 * predates the fix.
 *
 * 🚨 VULNERABLE: /api/settings/import uses `mergeLegacy`, which only
 * ever learned about `__proto__`.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 15503;
const HOST = process.env.HOST || '0.0.0.0';

const FORBIDDEN = ['__proto__', 'constructor', 'prototype'];

// ✅ FIXED — checks every known pollution path, at every recursion level.
function merge(target, source) {
  for (const key in source) {
    if (FORBIDDEN.includes(key)) continue;
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      if (!target[key]) target[key] = {};
      merge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}

// 🚨 VULNERABLE — an older implementation, kept around for the bulk
// import feature, never updated with the fuller denylist above.
function mergeLegacy(target, source) {
  for (const key in source) {
    if (key === '__proto__') continue;
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      if (!target[key]) target[key] = {};
      mergeLegacy(target[key], source[key]);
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
    <h1>⚙️ SettingsAPI — Prototype Pollution (Hard)</h1>
    <p>POST /api/settings (hardened) and POST /api/settings/import (legacy bulk-import path).</p>
  </body></html>`);
});

app.post('/api/settings', (req, res) => {
  merge(settingsStore, req.body || {});
  res.json({ status: 'saved' });
});

app.post('/api/settings/import', (req, res) => {
  mergeLegacy(settingsStore, req.body || {});
  res.json({ status: 'imported' });
});

app.get('/api/admin/check', (req, res) => {
  const freshUser = {};
  if (freshUser.isAdmin) {
    return res.json({ admin: true, flag: 'FLAG{proto_pollution_hard_ok}' });
  }
  res.json({ admin: false });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[SettingsAPI] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[SettingsAPI] Visit http://localhost:' + PORT + ' to begin.\n');
});
