/**
 * web-labs :: 01-auth :: 10-open-redirect (hard)
 *
 * The medium tier's protocol-relative bug is fixed — "//host" is now
 * explicitly rejected. This version also allows fully-qualified URLs,
 * but only if they start with the trusted app's own domain string —
 * looks like a solid allowlist.
 *
 * The bug: the check is a plain string prefix match, not real URL
 * parsing. A URL can legitimately contain "username:password@host"
 * before the actual host — anything before an "@" in the authority
 * section is userinfo, not the host a browser will actually connect
 * to. "http://trusted-app.local@attacker.com/" starts with
 * "http://trusted-app.local" (passing the check) but browsers will
 * actually connect to attacker.com. This is a well-documented, still
 * commonly found real bypass for naive redirect/SSRF allowlists.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8903;
const HOST = process.env.HOST || '0.0.0.0';
const TRUSTED_PREFIX = 'http://trusted-app.local';

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const { username, password, next } = req.body || {};
  if (username === 'jdoe' && password === 'letmein') {
    let target = '/dashboard';
    if (next) {
      if (next.startsWith('/') && !next.startsWith('//')) {
        target = next; // ✅ genuine relative paths, protocol-relative rejected
      } else if (next.startsWith(TRUSTED_PREFIX)) {
        target = next; // 🚨 naive string prefix check, not real URL parsing
      }
    }
    return res.redirect(target);
  }
  res.status(401).send('Invalid credentials. (Hint: jdoe / letmein). <a href="/login">Back</a>');
});

app.get('/dashboard', (req, res) => {
  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Dashboard</h1>
      <p>Welcome back, jdoe.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Open Redirect (hard) running at http://${HOST}:${PORT}`));
