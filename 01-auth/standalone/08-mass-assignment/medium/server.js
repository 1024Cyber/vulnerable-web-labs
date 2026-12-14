/**
 * web-labs :: 01-auth :: 08-mass-assignment (medium)
 *
 * The team clearly heard about the easy tier's bug and fixed it —
 * "role" is explicitly deleted from the signup body before it's used.
 * Good instinct, incomplete execution.
 *
 * The catch: somewhere along the way, a SEPARATE boolean field
 * ("isAdmin") was added that ALSO grants admin access — probably a
 * legacy flag from before the app had a proper role system, left in
 * for backwards compatibility. Nobody added it to the blocklist,
 * because the blocklist was written to fix "the role bug," not to
 * cover every field that happens to confer privilege.
 *
 * This matches a very common real pattern: apps often have more than
 * one field controlling the same privilege (role / isAdmin / isSuperUser
 * / accessLevel), and a blocklist that only thinks about the field
 * that was reported misses the others entirely.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8702;
const HOST = process.env.HOST || '0.0.0.0';

const users = {};

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/signup'));
app.get('/signup', (req, res) => res.sendFile(path.join(__dirname, 'public', 'signup.html')));

app.post('/api/signup', (req, res) => {
  const body = { ...(req.body || {}) };
  if (!body.username || !body.password) {
    return res.status(400).json({ error: 'username and password are required' });
  }
  if (users[body.username]) {
    return res.status(409).json({ error: 'username already taken' });
  }

  // ✅ "role" is explicitly stripped — the reported bug is fixed
  delete body.role;

  // 🚨 ...but isAdmin was never added to the blocklist, and it ALSO
  // grants admin access in this app's authorization logic.
  const newUser = { role: 'user', isAdmin: false, ...body };
  users[body.username] = newUser;

  res.json({ message: 'account created', user: { username: newUser.username, role: newUser.role, isAdmin: newUser.isAdmin } });
});

app.get('/admin', (req, res) => {
  const username = req.query.username;
  const user = users[username];
  if (!user) return res.status(401).send('Unknown user. Pass ?username=you');

  // Two separate fields both grant access — a leftover of an old system.
  if (user.role !== 'admin' && !user.isAdmin) {
    return res.status(403).send(`Forbidden — role="${user.role}", isAdmin=${user.isAdmin}.`);
  }

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Admin Panel</h1>
      <p style="color: green;"><b>FLAG{mass_assignment_medium_ok}</b><br>The "role" field is blocked, but "isAdmin" also grants access and wasn't.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Mass Assignment (medium) running at http://${HOST}:${PORT}`));
