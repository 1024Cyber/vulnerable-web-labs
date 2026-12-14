/**
 * web-labs :: 06-injection :: SQL Injection (Blind) — Hard
 *
 * The original /check endpoint now pads every response to a fixed
 * ~200ms, genuinely defeating simple timing injection against it. A
 * separate autocomplete-style search endpoint, added later for a "did
 * you mean" UI feature, was never touched by that fix — and it's
 * concatenation-built too, returning a plain result COUNT that can be
 * turned into the exact same true/false oracle a different way.
 *
 * 🚨 VULNERABLE: /api/users/search leaks a boolean through the number
 * of matching rows, not through text or timing.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const initSqlJs = require('sql.js');

const PORT = process.env.PORT || 14103;
const HOST = process.env.HOST || '0.0.0.0';

let db;
const FLAG = 'FLAG{sqli_blind_hard_ok}';

async function initDb() {
  const SQL = await initSqlJs();
  db = new SQL.Database();
  db.run(`CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, secret TEXT);`);
  db.run(`INSERT INTO users (username, secret) VALUES ('admin', '${FLAG}'), ('jsmith', 'nothing here');`);
}

const app = express();

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>👤 UserLookup — Blind SQLi (Hard)</h1>
    <p>GET /api/users/check?username=&lt;name&gt; (timing-normalized now) and
    GET /api/users/search?prefix=&lt;term&gt; → {"count": N}</p>
  </body></html>`);
});

// ✅ "FIXED" — pads every response to a fixed total time, defeating a
// simple injected-delay timing attack against this endpoint.
app.get('/api/users/check', (req, res) => {
  const start = Date.now();
  const username = String(req.query.username || '');
  const query = `SELECT 1 FROM users WHERE username = '${username}'`;
  try { db.exec(query); } catch (e) { /* identical response either way */ }
  const elapsed = Date.now() - start;
  const padding = Math.max(0, 200 - elapsed);
  setTimeout(() => res.json({ status: 'checked' }), padding);
});

// 🚨 VULNERABLE — added later for an autocomplete feature; same raw
// concatenation, and the row COUNT it returns is itself a usable oracle.
app.get('/api/users/search', (req, res) => {
  const prefix = String(req.query.prefix || '');
  const query = `SELECT username FROM users WHERE username LIKE '${prefix}%'`;
  console.log('[SQL EXECUTED]', query);
  try {
    const resultSets = db.exec(query);
    const count = resultSets.length > 0 ? resultSets[0].values.length : 0;
    res.json({ count });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

initDb().then(() => {
  app.listen(PORT, HOST, () => {
    console.log(`\n[UserLookup] Hard tier running at http://${HOST}:${PORT}`);
    console.log('[UserLookup] Visit http://localhost:' + PORT + ' to begin.\n');
  });
});
