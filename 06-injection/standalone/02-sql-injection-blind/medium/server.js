/**
 * web-labs :: 06-injection :: SQL Injection (Blind) — Medium
 *
 * UserLookup no longer reports whether a username exists — every
 * request gets the exact same response. The injection point is still
 * there, though, and SQLite has no SLEEP() function, but it doesn't
 * need one: a recursive CTE computing millions of rows takes real,
 * measurable wall-clock time, and you control whether it runs.
 *
 * 🚨 VULNERABLE: still raw string concatenation. The response BODY
 * never changes, but the response TIME does — inject a conditional
 * expensive computation and measure.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const initSqlJs = require('sql.js');

const PORT = process.env.PORT || 14102;
const HOST = process.env.HOST || '0.0.0.0';

let db;
const FLAG = 'FLAG{sqli_blind_medium_ok}';

async function initDb() {
  const SQL = await initSqlJs();
  db = new SQL.Database();
  db.run(`CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, secret TEXT);`);
  db.run(`INSERT INTO users (username, secret) VALUES ('admin', '${FLAG}'), ('jsmith', 'nothing here');`);
}

const app = express();

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>👤 UserLookup — Blind SQLi (Medium)</h1>
    <p>GET /api/users/check?username=&lt;name&gt; — always the same response now.</p>
  </body></html>`);
});

// 🚨 VULNERABLE — raw concatenation, no boolean leak, but no timing
// protection either: the query genuinely runs, however long it takes.
app.get('/api/users/check', (req, res) => {
  const username = String(req.query.username || '');
  const query = `SELECT 1 FROM users WHERE username = '${username}'`;
  console.log('[SQL EXECUTED]', query);
  try {
    db.exec(query); // result is discarded — only the TIME this takes is observable
  } catch (err) {
    // even errors give nothing away — identical response either way
  }
  res.json({ status: 'checked' });
});

initDb().then(() => {
  app.listen(PORT, HOST, () => {
    console.log(`\n[UserLookup] Medium tier running at http://${HOST}:${PORT}`);
    console.log('[UserLookup] Visit http://localhost:' + PORT + ' to begin.\n');
  });
});
