/**
 * web-labs :: 06-injection :: SQL Injection (UNION-based) — Easy
 *
 * ProductSearch — a public product search API. The search term is
 * concatenated directly into a SQL query with zero sanitization.
 *
 * 🚨 VULNERABLE: GET /api/products/search?q=<term> builds raw SQL via
 * string concatenation.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const initSqlJs = require('sql.js');

const PORT = process.env.PORT || 14001;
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
  db.run(`INSERT INTO secrets (secret) VALUES ('FLAG{sqli_union_easy_ok}');`);
}

const app = express();

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🛒 ProductSearch — SQL Injection UNION (Easy)</h1>
    <p>GET /api/products/search?q=&lt;term&gt;</p>
  </body></html>`);
});

// 🚨 VULNERABLE — raw string concatenation into SQL.
app.get('/api/products/search', (req, res) => {
  const q = String(req.query.q || '');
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
    console.log(`\n[ProductSearch] Easy tier running at http://${HOST}:${PORT}`);
    console.log('[ProductSearch] Visit http://localhost:' + PORT + ' to begin.\n');
  });
});
