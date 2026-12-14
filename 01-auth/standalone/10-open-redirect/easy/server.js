/**
 * web-labs :: 01-auth :: 10-open-redirect (easy)
 *
 * After login, the app sends you back to wherever you came from via a
 * "next" parameter — a common, legitimate UX feature (log in, then
 * return to the page you were trying to reach). The bug: that value is
 * used in a raw redirect with zero validation. Real attacks use this
 * for phishing (a link to the REAL trusted domain that silently bounces
 * to an attacker page — much harder for a victim, or even a spam
 * filter, to recognize as malicious than a raw attacker URL) and as a
 * building block in OAuth token/code theft chains.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8901;
const HOST = process.env.HOST || '0.0.0.0';

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const { username, password, next } = req.body || {};
  if (username === 'jdoe' && password === 'letmein') {
    // 🚨 whatever "next" the client supplied is used directly
    return res.redirect(next || '/dashboard');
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

app.listen(PORT, HOST, () => console.log(`[web-labs] Open Redirect (easy) running at http://${HOST}:${PORT}`));
