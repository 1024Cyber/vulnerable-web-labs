/**
 * web-labs :: 02-rate-limiting :: 01-login-cred-stuffing (easy)
 *
 * Zero rate limiting anywhere on the login endpoint. An attacker can
 * make unlimited login attempts against any username. This is the exact
 * condition that enabled the 23andMe breach (Akamai: 193B credential
 * stuffing attempts in 2024 — most against targets with no rate limit).
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10001;
const HOST = '0.0.0.0';

const USERS = {
  'alice': 'sunshine99',
  'bob':   'letmein123',
  'admin': 'S3cr3t-Admin!',
};

let attempts = 0;

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const { username = '', password = '' } = req.body;
  attempts++;
  console.log(`[attempt #${attempts}] ${username}:${password}`);

  if (USERS[username] && USERS[username] === password) {
    return res.send(`
      <html><body style="font-family:sans-serif;max-width:600px;margin:60px auto;">
        <h1>Welcome, ${username}!</h1>
        <p style="color:green;"><b>FLAG{cred_stuffing_easy_ok}</b><br>
        Logged in after ${attempts} total server attempts — no rate limit stopped you.</p>
      </body></html>
    `);
  }
  res.status(401).send('Invalid credentials. <a href="/login">Try again</a>');
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Login Cred Stuffing (easy) running at http://${HOST}:${PORT}`));
