/**
 * web-labs :: 01-auth :: 10-open-redirect (medium)
 *
 * The obvious fix has been applied: "next" must start with "/" — no
 * more "http://evil.com" directly. Looks like a relative-path-only
 * restriction.
 *
 * The bug: "//evil.com" also starts with "/". Browsers treat a URL
 * beginning with "//" as protocol-relative — i.e. a full absolute URL
 * using whatever scheme (http/https) the current page was loaded
 * with. The validation's mental model ("starts with / means relative
 * path") doesn't match how browsers actually interpret the string.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8902;
const HOST = process.env.HOST || '0.0.0.0';

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const { username, password, next } = req.body || {};
  if (username === 'jdoe' && password === 'letmein') {
    // ✅ "fixed" — only relative paths allowed... or so it looks
    const target = (next && next.startsWith('/')) ? next : '/dashboard';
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

app.listen(PORT, HOST, () => console.log(`[web-labs] Open Redirect (medium) running at http://${HOST}:${PORT}`));
