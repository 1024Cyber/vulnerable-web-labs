/**
 * web-labs :: 06-injection :: SQL Injection (Blind) — Easy
 *
 * UserLookup — a "is this username taken?" check used during signup.
 * It returns no data directly, just true/false — but that boolean IS
 * the oracle: inject a condition and read its truth value off the
 * response.
 *
 * 🚨 VULNERABLE: GET /api/users/check?username=<name> builds raw SQL
 * via string concatenation and returns {exists: true/false} straight
 * from whether any row matched.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const initSqlJs = require('sql.js');

const PORT = process.env.PORT || 14101;
const HOST = process.env.HOST || '0.0.0.0';

let db;
const FLAG = 'FLAG{sqli_blind_easy_ok}';

async function initDb() {
  const SQL = await initSqlJs();
  db = new SQL.Database();
  db.run(`CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, secret TEXT);`);
  db.run(`INSERT INTO users (username, secret) VALUES ('admin', '${FLAG}'), ('jsmith', 'nothing here');`);
}

const app = express();

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>👤 UserLookup — Blind SQLi (Easy)</h1>
    <p>GET /api/users/check?username=&lt;name&gt; → {"exists": true|false}</p>
  </body></html>`);
});

// 🚨 VULNERABLE — raw concatenation; the boolean result IS the oracle.
app.get('/api/users/check', (req, res) => {
  const username = String(req.query.username || '');
  const query = `SELECT 1 FROM users WHERE username = '${username}'`;
  console.log('[SQL EXECUTED]', query);
  try {
    const resultSets = db.exec(query);
    const exists = resultSets.length > 0 && resultSets[0].values.length > 0;
    res.json({ exists });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

initDb().then(() => {
  app.listen(PORT, HOST, () => {
    console.log(`\n[UserLookup] Easy tier running at http://${HOST}:${PORT}`);
    console.log('[UserLookup] Visit http://localhost:' + PORT + ' to begin.\n');
  });
});
