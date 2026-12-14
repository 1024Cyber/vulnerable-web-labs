/**
 * web-labs :: 01-auth :: 06-2fa-otp-bypass (hard)
 *
 * Both earlier bugs are fixed: verification genuinely gates access
 * (no client-trusted flag), and resending properly invalidates old
 * codes and doesn't reset any attempt budget.
 *
 * This app also has a separate "login with code" passwordless flow
 * (no password at all — request a code, submit it, you're in). The
 * bug: the verify endpoint checks whether the SUBMITTED code is valid
 * for ANY currently pending request, then logs the caller in as
 * whatever username they ALSO submitted alongside it — without ever
 * confirming that code was actually issued to that specific username.
 *
 * This mirrors a real, heavily-upvoted disclosed report (959 upvotes)
 * describing exactly this class of bug in a major app's OTP login/
 * logout flow — "any user can login as other user" via the code not
 * being bound to who it was issued to.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8503;
const HOST = process.env.HOST || '0.0.0.0';

const KNOWN_USERS = ['jdoe', 'admin'];
const pendingCodes = {}; // code -> username it was issued to

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/request-login-code', (req, res) => {
  const { username } = req.body || {};
  if (!KNOWN_USERS.includes(username)) return res.status(400).send('Unknown user.');

  const code = String(Math.floor(1000 + Math.random() * 9000));
  pendingCodes[code] = username;
  console.log(`[LOGIN CODE] username=${username} code=${code}`); // "sent" to that user's real device

  res.send(`Code sent to ${username}'s device. (Check server console if this is your own account, for testing.)`);
});

// 🚨 VULNERABLE — checks the code is valid for SOMEONE, then trusts
// whatever username was submitted alongside it, without cross-checking
// that the code was actually issued to that username.
app.post('/verify-login-code', (req, res) => {
  const { username, code } = req.body || {};

  const issuedTo = pendingCodes[code];
  if (!issuedTo) return res.status(401).send('Invalid or expired code.');

  // Correct behavior would be: if (issuedTo !== username) reject.
  // This app skips that check entirely.
  delete pendingCodes[code]; // single use, at least that part is fine

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Welcome, ${username}</h1>
      ${username === 'admin'
        ? `<p style="color: green;"><b>FLAG{otp_bypass_hard_ok}</b><br>You used a code issued to "${issuedTo}" to log in as "${username}" instead — the code was never bound to a specific user.</p>`
        : `<p>Logged in as ${username}. Try requesting a code for your own account, then using it to authenticate as someone else.</p>`
      }
    </body></html>
  `);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] OTP Not Bound To User (hard) running at http://${HOST}:${PORT}`));
