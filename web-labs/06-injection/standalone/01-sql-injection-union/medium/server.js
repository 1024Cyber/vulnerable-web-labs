/**
 * web-labs :: 06-injection :: SQL Injection (UNION-based) — Medium
 *
 * ProductSearch now blocks the word "union" before running the query —
 * but the check only looks for the exact lowercase spelling. SQL
 * keywords are case-insensitive to the database; they are not
 * case-insensitive to a filter that forgot `.toLowerCase()`.
 *
 * 🚨 VULNERABLE: `q.includes('union')` never matches `UNION`, `Union`,
 * or any other capitalization — and SQLite parses all of them exactly
 * the same way.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const initSqlJs = require('sql.js');

const PORT = process.env.PORT || 14002;
const HOST = process.env.HOST || '0.0.0.0';

let db;

async function initDb() {
  const SQL = await initSqlJs();
  db = new SQL.Database();
  db.run(`CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price REAL);`);
  db.run(`CREATE TABLE secrets (id INTEGER PRIMARY KEY, secret TEXT);`);
  db.run(`
    INSERT INTO products (name, price) VALUES
      ('Widget', 9.99), ('Gadget', 19.99), ('Gizmo', 29.99);
  `);
  db.run(`INSERT INTO secrets (secret) VALUES ('FLAG{sqli_union_medium_ok}');`);
}

const app = express();

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🛒 ProductSearch — SQL Injection UNION (Medium)</h1>
    <p>GET /api/products/search?q=&lt;term&gt; — "union" is blocked.</p>
  </body></html>`);
});

// 🚨 VULNERABLE — case-SENSITIVE check for the lowercase word only.
// SQLite doesn't care what case you write a keyword in; this filter does.
app.get('/api/products/search', (req, res) => {
  const q = String(req.query.q || '');
  if (q.includes('union')) {
    return res.status(400).json({ error: 'forbidden keyword detected' });
  }
  const query = `SELECT id, name, price FROM products WHERE name LIKE '%${q}%'`;
  console.log('[SQL EXECUTED]', query);
  try {
    const resultSets = db.exec(query);
    const rows = [];
    for (const rs of resultSets) {
      for (const v of rs.values) rows.push(Object.fromEntries(rs.columns.map((c, i) => [c, v[i]])));
    }
    res.json({ results: rows });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

initDb().then(() => {
  app.listen(PORT, HOST, () => {
    console.log(`\n[ProductSearch] Medium tier running at http://${HOST}:${PORT}`);
    console.log('[ProductSearch] Visit http://localhost:' + PORT + ' to begin.\n');
  });
});
