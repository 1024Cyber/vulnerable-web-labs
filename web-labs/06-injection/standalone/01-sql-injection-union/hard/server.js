/**
 * web-labs :: 06-injection :: SQL Injection (UNION-based) — Hard
 *
 * The `q` search parameter is now thoroughly sanitized — comments and
 * whitespace are stripped before checking for "union", closing both
 * the easy and medium bypasses. A separate `sort` parameter, used to
 * build the ORDER BY clause, was added later for a "sort results"
 * feature and never got any validation at all.
 *
 * 🚨 VULNERABLE: `sort` is concatenated directly into the query,
 * letting a semicolon start a second, entirely different statement —
 * sqlite (via sql.js) executes stacked statements in one call.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const initSqlJs = require('sql.js');

const PORT = process.env.PORT || 14003;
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
  db.run(`INSERT INTO secrets (secret) VALUES ('FLAG{sqli_union_hard_ok}');`);
}

const app = express();

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🛒 ProductSearch — SQL Injection UNION (Hard)</h1>
    <p>GET /api/products/search?q=&lt;term&gt;&amp;sort=&lt;column&gt;</p>
  </body></html>`);
});

// ✅ `q` — strips comments and whitespace before checking for "union",
// closing the easy and medium bypasses.
function containsUnionTrick(input) {
  const stripped = String(input)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--.*$/gm, '')
    .replace(/\s+/g, '');
  return /union/i.test(stripped);
}

app.get('/api/products/search', (req, res) => {
  const q = String(req.query.q || '');
  if (containsUnionTrick(q)) {
    return res.status(400).json({ error: 'forbidden keyword detected' });
  }
  // 🚨 VULNERABLE — `sort`, added later, has no validation at all.
  const sort = String(req.query.sort || 'id');
  const query = `SELECT id, name, price FROM products WHERE name LIKE '%${q}%' ORDER BY ${sort}`;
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
    console.log(`\n[ProductSearch] Hard tier running at http://${HOST}:${PORT}`);
    console.log('[ProductSearch] Visit http://localhost:' + PORT + ' to begin.\n');
  });
});
