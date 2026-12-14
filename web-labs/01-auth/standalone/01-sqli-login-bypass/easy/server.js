/**
 * web-labs :: 01-auth :: 01-sqli-login-bypass (easy)
 *
 * Intentionally vulnerable login endpoint — builds a SQL query via
 * raw string concatenation instead of parameterized queries.
 *
 * DO NOT deploy this anywhere but localhost / your own isolated lab network.
 */

const express = require('express');
const session = require('express-session');
const path = require('path');
const initSqlJs = require('sql.js');

const PORT = process.env.PORT || 8001;
const HOST = process.env.HOST || '0.0.0.0';

let db;

async function initDb() {
  const SQL = await initSqlJs();
  db = new SQL.Database();

  db.run(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY,
      username TEXT,
      password TEXT,
      role TEXT
    );
  `);

  db.run(`
    INSERT INTO users (username, password, role) VALUES
      ('admin', 'S3cur3P@ssw0rd!2024', 'admin'),
      ('jsmith', 'summer2023', 'user'),
      ('mklein', 'ilovecats99', 'user');
  `);
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(session({
  secret: 'lab-secret-not-for-prod',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false } // plain HTTP lab, intentionally not Secure so Burp/curl see it clearly
}));

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));

app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// ============================================================
// VULNERABLE ENDPOINT — raw string-concatenated SQL query
// ============================================================
app.post('/login', (req, res) => {
  const { username, password } = req.body || {};

  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).send('Missing username or password.');
  }

  // 🚨 Intentionally vulnerable: no parameterization, no input sanitization
  const query = `SELECT * FROM users WHERE username = '${username}' AND password = '${password}'`;

  console.log('[SQL EXECUTED]', query); // printed to server console for learning/debugging

  let result;
  try {
    result = db.exec(query);
  } catch (err) {
    // Verbose error on purpose — real-world apps leak this all the time
    return res.status(400).send(`<pre>Login error: ${err.message}</pre><a href="/login">Back</a>`);
  }

  if (result.length > 0 && result[0].values.length > 0) {
    const columns = result[0].columns;
    const row = result[0].values[0];
    const user = Object.fromEntries(columns.map((c, i) => [c, row[i]]));

    req.session.user = { username: user.username, role: user.role };
    return res.redirect('/dashboard');
  }

  return res.status(401).send('Invalid username or password. <a href="/login">Try again</a>');
});

app.get('/dashboard', (req, res) => {
  if (!req.session.user) return res.redirect('/login');

  const isAdmin = req.session.user.role === 'admin';

  res.send(`
    <html>
      <head><title>Dashboard</title></head>
      <body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
        <h1>Welcome, ${req.session.user.username}</h1>
        <p>Role: <b>${req.session.user.role}</b></p>
        ${isAdmin
          ? '<p style="color: green;"><b>FLAG{sqli_login_bypass_easy_ok}</b><br>You authenticated as admin without knowing the password.</p>'
          : '<p>You are logged in as a regular user. The objective is to reach the admin dashboard.</p>'
        }
        <a href="/logout">Logout</a>
      </body>
    </html>
  `);
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

initDb().then(() => {
  app.listen(PORT, HOST, () => {
    console.log(`[web-labs] SQLi Login Bypass (easy) running at http://${HOST}:${PORT}`);
    if (PORT == 80) {
      console.log('[web-labs] Note: binding port 80 requires root. Run with sudo, or set PORT=3001.');
    }
  });
}).catch((err) => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});
