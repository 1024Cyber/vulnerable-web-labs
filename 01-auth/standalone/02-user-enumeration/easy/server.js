/**
 * web-labs :: 01-auth :: 02-user-enumeration (easy)
 *
 * The login endpoint returns a DIFFERENT message depending on whether the
 * username exists at all vs. exists but the password was wrong. This is
 * one of the most common real-world enumeration bugs — teams add "helpful"
 * error messages without realizing they leak account existence.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8101;
const HOST = process.env.HOST || '0.0.0.0';

const USERS = {
  admin:  { password: 'W1nter-Is-Coming!' },
  jsmith: { password: 'summer2023' },
  mklein: { password: 'ilovecats99' },
};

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

  // 🚨 Two different messages leak which usernames are valid
  if (!user) {
    return res.status(401).send('No account found with that username. <a href="/login">Try again</a>');
  }
  if (user.password !== password) {
    return res.status(401).send('Incorrect password. <a href="/login">Try again</a>');
  }

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Welcome, ${username}</h1>
      <p style="color: green;"><b>FLAG{user_enum_easy_ok}</b><br>You confirmed a valid username via the differing error messages, then logged in.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] User Enumeration (easy) running at http://${HOST}:${PORT}`));
