/**
 * web-labs :: 01-auth :: 02-user-enumeration (medium)
 *
 * The error message is now IDENTICAL for both cases — that fix worked.
 * But there's still a timing side-channel: when the username exists, the
 * server does expensive password hashing/comparison before rejecting.
 * When it doesn't exist, it rejects immediately. This mirrors a very
 * common real-world mistake (short-circuiting only on the "user not
 * found" branch), and is measurable with repeated requests / Burp's
 * response-time column.
 */

const express = require('express');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 8102;
const HOST = process.env.HOST || '0.0.0.0';

const USERS = {
  admin:  { password: 'W1nter-Is-Coming!' },
  jsmith: { password: 'summer2023' },
  mklein: { password: 'ilovecats99' },
};

function expensiveHashCompare(password, expected) {
  // Simulates a real password hash comparison (e.g. bcrypt/argon2 cost).
  const derived = crypto.pbkdf2Sync(password, 'lab-salt', 150000, 32, 'sha256').toString('hex');
  const expectedDerived = crypto.pbkdf2Sync(expected, 'lab-salt', 150000, 32, 'sha256').toString('hex');
  return derived === expectedDerived;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).send('Missing username or password.');
  }

  const user = USERS[username];

  // ✅ Same message either way...
  if (!user) {
    return res.status(401).send('Invalid username or password. <a href="/login">Try again</a>');
  }

  // 🚨 ...but this expensive comparison only runs when the user exists,
  // creating a measurable timing gap.
  const ok = expensiveHashCompare(password, user.password);
  if (!ok) {
    return res.status(401).send('Invalid username or password. <a href="/login">Try again</a>');
  }

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Welcome, ${username}</h1>
      <p style="color: green;"><b>FLAG{user_enum_medium_ok}</b><br>You used response timing to confirm a valid username, then logged in.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] User Enumeration (medium) running at http://${HOST}:${PORT}`));
