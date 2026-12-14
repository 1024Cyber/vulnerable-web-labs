/**
 * web-labs :: 02-rate-limiting :: 01-login-cred-stuffing (hard)
 *
 * Both earlier bypasses are fixed: X-Real-IP and X-Forwarded-For are
 * completely ignored, only the real TCP remote address is used.
 *
 * The remaining bug: the attempt counter is RESET TO ZERO on a
 * successful login. This is a real pattern teams introduce to avoid
 * locking out legitimate users who mistype their password a few times
 * before getting it right — but it also means:
 *   1. Guess the low-priv user's easy password (resets counter)
 *   2. Log out immediately
 *   3. Now try 5 more guesses against admin before being blocked again
 *   4. Repeat: get one right, reset, guess 5 more
 *
 * Grounded in: Dec 2024 fintech bug bounty writeup — "I noticed the
 * rate-limiting mechanism kicking in after five failed login attempts
 * [but] there was no delay between attempts. This was my cue to slow
 * down, analyze, and find that crack."
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10003;
const HOST = '0.0.0.0';
const MAX = 5;

const USERS = {
  alice: 'sunshine99',    // easy, in any top-1000 list
  bob:   'letmein123',    // also easy
  admin: 'Tr0ub4dor&3',  // the real target — not in common lists
};
const counts = {};

function getIp(req) {
  // ✅ ignores proxy headers entirely
  return req.socket.remoteAddress;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const ip = getIp(req);
  const { username = '', password = '' } = req.body;
  const n = (counts[ip] || 0) + 1;

  if (n > MAX) return res.status(429).send('Too many failed attempts. Wait 15 minutes.');

  if (USERS[username] && USERS[username] === password) {
    // 🚨 Successful login resets the counter — the bypass window
    counts[ip] = 0;
    if (username === 'admin') {
      return res.send(`
        <html><body style="font-family:sans-serif;max-width:600px;margin:60px auto;">
          <h1>Welcome, admin!</h1>
          <p style="color:green;"><b>FLAG{cred_stuffing_hard_ok}</b><br>
          You used a success on a low-priv account to reset the counter, then pivoted to admin.</p>
        </body></html>
      `);
    }
    return res.send(`Welcome, ${username}! Counter reset. <a href="/login">Keep going?</a>`);
  }

  counts[ip] = n;
  res.status(401).send(`Invalid. Failed attempts: ${n}/${MAX}. <a href="/login">Try again</a>`);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Login Cred Stuffing (hard) running at http://${HOST}:${PORT}`));
