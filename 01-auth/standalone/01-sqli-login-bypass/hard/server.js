/**
 * web-labs :: 01-auth :: 01-sqli-login-bypass (hard)
 *
 * The main /login endpoint uses a real parameterized query — it is NOT
 * vulnerable. But the app also ships a "device quick-login" feature
 * (visible in the page source as a hidden form field) meant to let a
 * previously-trusted device skip the password. That endpoint builds a
 * query by concatenating a numeric ID directly, with no quotes to
 * escape — a classic case of "we sanitized the obvious input and missed
 * the internal-looking one."
 */

const express = require('express');
const session = require('express-session');
const path = require('path');
const initSqlJs = require('sql.js');

const PORT = process.env.PORT || 8003;
const HOST = process.env.HOST || '0.0.0.0';

let db, SQL;

async function initDb() {
  SQL = await initSqlJs();
  db = new SQL.Database();
  db.run(`CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, password TEXT, role TEXT);`);
  // Note: admin is NOT id 1, so a naive "OR 1=1" won't obviously surface it first.
  db.run(`
    INSERT INTO users (username, password, role) VALUES
      ('jsmith', 'summer2023', 'user'),
      ('mklein', 'ilovecats99', 'user'),
      ('admin', 'C0rrect-H0rse-B@ttery', 'admin');
  `);
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: 'lab-secret-not-for-prod',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false }
}));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

// ✅ SAFE — real parameterized query
app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).send('Missing username or password.');
  }

  const stmt = db.prepare('SELECT * FROM users WHERE username = :u AND password = :p');
  stmt.bind({ ':u': username, ':p': password });

  let user = null;
  if (stmt.step()) user = stmt.getAsObject();
  stmt.free();

  if (user) {
    req.session.user = { username: user.username, role: user.role };
    return res.redirect('/dashboard');
  }
  return res.status(401).send('Invalid username or password. <a href="/login">Try again</a>');
});

// 🚨 VULNERABLE — "device quick-login", numeric context, no parameterization
app.post('/device-login', (req, res) => {
  const { device_id } = req.body || {};
  if (typeof device_id !== 'string') {
    return res.status(400).send('Missing device_id.');
  }

  const query = `SELECT * FROM users WHERE id = ${device_id}`;
  console.log('[SQL EXECUTED]', query);

  let result;
  try {
    result = db.exec(query);
  } catch (err) {
    return res.status(400).send(`<pre>Device login error: ${err.message}</pre><a href="/login">Back</a>`);
  }

  if (result.length > 0 && result[0].values.length > 0) {
    const columns = result[0].columns;
    const row = result[0].values[0];
    const user = Object.fromEntries(columns.map((c, i) => [c, row[i]]));
    req.session.user = { username: user.username, role: user.role };
    return res.redirect('/dashboard');
  }
  return res.status(401).send('Device not recognized. <a href="/login">Back</a>');
});

app.get('/dashboard', (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  const isAdmin = req.session.user.role === 'admin';
  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Welcome, ${req.session.user.username}</h1>
      <p>Role: <b>${req.session.user.role}</b></p>
      ${isAdmin
        ? '<p style="color: green;"><b>FLAG{sqli_login_bypass_hard_ok}</b><br>You found the hidden endpoint and injected past it.</p>'
        : '<p>Logged in as a regular user. Objective: reach the admin dashboard.</p>'}
      <a href="/logout">Logout</a>
    </body></html>
  `);
});

app.get('/logout', (req, res) => { req.session.destroy(() => res.redirect('/login')); });

initDb().then(() => {
  app.listen(PORT, HOST, () => console.log(`[web-labs] SQLi Login Bypass (hard) running at http://${HOST}:${PORT}`));
}).catch((err) => { console.error(err); process.exit(1); });
