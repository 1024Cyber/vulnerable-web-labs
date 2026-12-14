/**
 * web-labs :: 01-auth :: 03-bruteforce-no-ratelimit (easy)
 *
 * No rate limiting, no lockout, no CAPTCHA. Unlimited login attempts.
 * Still an extremely common real-world finding — plenty of paid bug
 * bounty reports are simply "no rate limiting on /login" with nothing
 * fancier going on.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8201;
const HOST = process.env.HOST || '0.0.0.0';

const USERS = {
  jdoe: { password: 'letmein123' },
};

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

let attemptCount = 0;

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  attemptCount++;
  console.log(`[attempt #${attemptCount}] username=${username} password=${password}`);

  const user = USERS[username];
  if (!user || user.password !== password) {
    return res.status(401).send('Invalid username or password. <a href="/login">Try again</a>');
  }

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Welcome, ${username}</h1>
      <p style="color: green;"><b>FLAG{bruteforce_easy_ok}</b><br>Found after ${attemptCount} total attempts against this server — no rate limit stopped you.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Brute Force (easy) running at http://${HOST}:${PORT}`));
