/**
 * web-labs :: 02-rate-limiting :: 03-password-reset-exhaustion (easy)
 * No rate limit on reset requests AND tokens never expire.
 * Attacker can flood the endpoint (email spam/DoS) and also
 * brute-force the numeric token at leisure.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10201;
const HOST = '0.0.0.0';

const USERS = { admin: 'realpassword', jdoe: 'letmein' };
const resetTokens = {}; // token -> username (never deleted without use)
let issued = 0;

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/forgot'));
app.get('/forgot', (req, res) => res.sendFile(path.join(__dirname, 'public', 'forgot.html')));
app.get('/reset', (req, res) => res.sendFile(path.join(__dirname, 'public', 'reset.html')));

app.post('/forgot', (req, res) => {
  const { email = '' } = req.body;
  issued++;
  // 🚨 No rate limit — unlimited requests
  const token = String(Math.floor(Math.random() * 10000)).padStart(4, '0'); // 4-digit numeric
  const user = Object.keys(USERS).find(u => u + '@lab.local' === email);
  if (user) {
    resetTokens[token] = user;
    console.log(`[RESET #${issued}] ${email} → token: ${token}`);
  }
  res.send(`If that account exists, a reset code was sent (check server console). <a href="/reset">Enter code</a>`);
});

app.post('/reset', (req, res) => {
  const { token = '', newpass = '' } = req.body;
  const user = resetTokens[token];
  if (!user) return res.status(401).send(`Invalid token. <a href="/reset">Try again</a>`);
  USERS[user] = newpass;
  delete resetTokens[token];
  res.send(`
    <html><body style="font-family:sans-serif;max-width:600px;margin:60px auto;">
      <h1>Password reset for ${user}</h1>
      <p style="color:green;"><b>FLAG{reset_exhaustion_easy_ok}</b><br>
      No rate limit + non-expiring 4-digit token = brute-forceable with ${issued} total server requests logged.</p>
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Password Reset Exhaustion (easy) running at http://${HOST}:${PORT}`));
