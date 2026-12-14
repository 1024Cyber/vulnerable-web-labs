/**
 * web-labs :: 01-auth :: 01-sqli-login-bypass (medium)
 *
 * A naive blacklist filter has been added — it strips the literal
 * (case-sensitive) substrings "OR" and "--" before building the query.
 * This is a very common real-world "fix" that doesn't actually fix anything.
 */

const express = require('express');
const session = require('express-session');
const path = require('path');
const initSqlJs = require('sql.js');

const PORT = process.env.PORT || 8002;
const HOST = process.env.HOST || '0.0.0.0';

let db;

async function initDb() {
  const SQL = await initSqlJs();
  db = new SQL.Database();
  db.run(`CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, password TEXT, role TEXT);`);
  db.run(`
    INSERT INTO users (username, password, role) VALUES
      ('admin', 'Tr0ub4dor&3', 'admin'),
      ('jsmith', 'summer2023', 'user'),
      ('mklein', 'ilovecats99', 'user');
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

// 🚨 Naive blacklist — case-sensitive, only strips exact "OR" and "--"
function weakFilter(input) {
  return input.replace(/OR/g, '').replace(/--/g, '');
}

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).send('Missing username or password.');
  }

  const safeUsername = weakFilter(username);
  const safePassword = weakFilter(password);

  const query = `SELECT * FROM users WHERE username = '${safeUsername}' AND password = '${safePassword}'`;
  console.log('[SQL EXECUTED]', query);

  let result;
  try {
    result = db.exec(query);
  } catch (err) {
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
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Welcome, ${req.session.user.username}</h1>
      <p>Role: <b>${req.session.user.role}</b></p>
      ${isAdmin
        ? '<p style="color: green;"><b>FLAG{sqli_login_bypass_medium_ok}</b><br>You bypassed the blacklist filter.</p>'
        : '<p>Logged in as a regular user. Objective: reach the admin dashboard.</p>'}
      <a href="/logout">Logout</a>
    </body></html>
  `);
});

app.get('/logout', (req, res) => { req.session.destroy(() => res.redirect('/login')); });

initDb().then(() => {
  app.listen(PORT, HOST, () => console.log(`[web-labs] SQLi Login Bypass (medium) running at http://${HOST}:${PORT}`));
}).catch((err) => { console.error(err); process.exit(1); });
