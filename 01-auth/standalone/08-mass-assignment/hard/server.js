/**
 * web-labs :: 01-auth :: 08-mass-assignment (hard)
 *
 * Both earlier bugs are genuinely fixed here: "role" is validated
 * against a strict allowlist (only "user" or "guest" are accepted),
 * and the standalone "isAdmin" flag from the medium tier has been
 * removed from the codebase entirely — there's only one field that
 * controls privilege now, and it's checked properly. Or so it seems.
 *
 * The remaining bug is HTTP Parameter Pollution: this endpoint accepts
 * form-urlencoded data, and when the SAME parameter name is sent more
 * than once (role=user&role=admin), Express's body parser turns it
 * into an array. The validation code and the "build the user record"
 * code were written by different people at different times, and they
 * each pick a different element out of that array — validation checks
 * the FIRST occurrence, but the object that actually gets saved is
 * built from the LAST one. Send the safe value first and the real
 * payload second, and the check and the effect disagree.
 *
 * This is a well-documented real bug class — different frameworks and
 * even different layers of the same stack (validator vs. web server vs.
 * WAF) often disagree about which duplicate parameter "wins," and that
 * disagreement is exactly the gap attackers exploit.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8703;
const HOST = process.env.HOST || '0.0.0.0';

const ALLOWED_SELF_SIGNUP_ROLES = ['user', 'guest'];
const users = {};

const app = express();
app.use(express.urlencoded({ extended: true })); // qs — duplicate keys become arrays
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/signup'));
app.get('/signup', (req, res) => res.sendFile(path.join(__dirname, 'public', 'signup.html')));

app.post('/api/signup', (req, res) => {
  const { username, password } = req.body || {};
  const rawRole = req.body ? req.body.role : undefined;

  if (!username || !password) {
    return res.status(400).json({ error: 'username and password are required' });
  }
  if (users[username]) {
    return res.status(409).json({ error: 'username already taken' });
  }

  // ✅ Validation — written to check whichever value came FIRST
  const roleForValidation = Array.isArray(rawRole) ? rawRole[0] : rawRole;
  const roleToValidate = roleForValidation || 'user';
  if (!ALLOWED_SELF_SIGNUP_ROLES.includes(roleToValidate)) {
    return res.status(400).json({ error: `role must be one of: ${ALLOWED_SELF_SIGNUP_ROLES.join(', ')}` });
  }

  // 🚨 Object construction — written later by someone else, uses
  // whichever value came LAST. If only one "role" was sent, these
  // are identical and everything looks correctly validated.
  const roleForStorage = Array.isArray(rawRole) ? rawRole[rawRole.length - 1] : rawRole;
  const finalRole = roleForStorage || 'user';

  users[username] = { username, password, role: finalRole };
  res.json({ message: 'account created', user: { username, role: finalRole } });
});

app.get('/admin', (req, res) => {
  const username = req.query.username;
  const user = users[username];
  if (!user) return res.status(401).send('Unknown user. Pass ?username=you');
  if (user.role !== 'admin') return res.status(403).send(`Forbidden — role="${user.role}".`);

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Admin Panel</h1>
      <p style="color: green;"><b>FLAG{mass_assignment_hard_ok}</b><br>Validation checked the first "role" value, storage used the last one — sending both let you slip past.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Mass Assignment via HPP (hard) running at http://${HOST}:${PORT}`));
