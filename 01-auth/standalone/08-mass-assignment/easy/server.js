/**
 * web-labs :: 01-auth :: 08-mass-assignment (easy)
 *
 * Signup builds the new user object by spreading the ENTIRE request
 * body — whatever fields the client sends, all of them become
 * properties on the user record. There's no allowlist of which fields
 * a self-signup request is actually permitted to set.
 *
 * This is one of the most common real privilege-escalation bugs
 * (OWASP API3/API6, and the exact pattern in numerous disclosed
 * reports): add "role":"admin" to your own signup JSON and you're
 * an admin the moment your account is created.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8701;
const HOST = process.env.HOST || '0.0.0.0';

const users = {}; // username -> user object

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/signup'));
app.get('/signup', (req, res) => res.sendFile(path.join(__dirname, 'public', 'signup.html')));

app.post('/api/signup', (req, res) => {
  const body = req.body || {};
  if (!body.username || !body.password) {
    return res.status(400).json({ error: 'username and password are required' });
  }
  if (users[body.username]) {
    return res.status(409).json({ error: 'username already taken' });
  }

  // 🚨 Every field the client sent becomes part of the user record —
  // including ones the signup form never exposed.
  const newUser = { role: 'user', ...body };
  users[body.username] = newUser;

  res.json({ message: 'account created', user: { username: newUser.username, role: newUser.role } });
});

app.get('/api/whoami', (req, res) => {
  const username = req.query.username;
  const user = users[username];
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json({ username: user.username, role: user.role });
});

app.get('/admin', (req, res) => {
  const username = req.query.username;
  const user = users[username];
  if (!user) return res.status(401).send('Unknown user. Pass ?username=you');
  if (user.role !== 'admin') return res.status(403).send(`Forbidden — your role is "${user.role}".`);

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Admin Panel</h1>
      <p style="color: green;"><b>FLAG{mass_assignment_easy_ok}</b><br>You signed yourself up as admin by including "role":"admin" in the signup body.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Mass Assignment (easy) running at http://${HOST}:${PORT}`));
