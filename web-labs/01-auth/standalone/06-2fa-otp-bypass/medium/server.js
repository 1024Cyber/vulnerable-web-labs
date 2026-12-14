/**
 * web-labs :: 01-auth :: 06-2fa-otp-bypass (medium)
 *
 * The response-trust bug from the easy tier is fixed — verification
 * genuinely happens server-side and access is granted directly by
 * /verify-otp itself, nothing to skip.
 *
 * The remaining bug: attempts are capped at 3 per code (looks correct),
 * but requesting a new code ("Resend") resets that counter to 0 AND
 * — critically — never invalidates the codes issued earlier. Every
 * resend just adds one more permanently-valid code to the set. Enough
 * resend+guess cycles and the pool of currently-accepted codes keeps
 * growing until a guess lands.
 *
 * This matches a real disclosed pattern (HackerOne #2529780 — OTP
 * remained valid/reusable even after a new one was generated) and the
 * general "resend resets the limiter" class of report. For lab
 * practicality the code space here is shrunk to 2 digits (00-99)
 * instead of a real 4-6 digit code — the technique is identical either
 * way, a real one just needs more automated requests.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8502;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_ATTEMPTS = 3;

const USERS = { jdoe: { password: 'letmein' } };
const otpState = {}; // username -> { validCodes: Set<string>, attemptsRemaining: number }

function issueNewCode(username) {
  if (!otpState[username]) otpState[username] = { validCodes: new Set(), attemptsRemaining: MAX_ATTEMPTS };
  const code = String(Math.floor(Math.random() * 100)).padStart(2, '0');
  otpState[username].validCodes.add(code); // 🚨 old codes never removed
  otpState[username].attemptsRemaining = MAX_ATTEMPTS; // 🚨 resets on every resend
  console.log(`[OTP] username=${username} new code=${code} (total valid codes now: ${otpState[username].validCodes.size})`);
  return code;
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (USERS[username] && USERS[username].password === password) {
    issueNewCode(username);
    return res.redirect(`/otp-page?username=${encodeURIComponent(username)}`);
  }
  res.status(401).send('Invalid credentials. (Hint: jdoe / letmein). <a href="/login">Back</a>');
});

app.get('/otp-page', (req, res) => res.sendFile(path.join(__dirname, 'public', 'otp.html')));

app.post('/resend-otp', (req, res) => {
  const { username } = req.body || {};
  if (!USERS[username]) return res.status(400).send('Unknown user.');
  issueNewCode(username);
  res.send('New code issued (2-digit, 00-99 — check server console). Attempt counter reset.');
});

app.post('/verify-otp', (req, res) => {
  const { username, otp } = req.body || {};
  const state = otpState[username];
  if (!state) return res.status(400).send('No pending OTP for this user.');

  if (state.attemptsRemaining <= 0) {
    return res.status(429).send('Too many attempts. Request a new code first.');
  }
  state.attemptsRemaining -= 1;

  if (state.validCodes.has(otp)) {
    return res.send(`
      <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
        <h1>Welcome, ${username}</h1>
        <p style="color: green;"><b>FLAG{otp_bypass_medium_ok}</b><br>You brute-forced the 2-digit code by resending to keep resetting your attempt budget while old codes stayed valid.</p>
      </body></html>
    `);
  }
  res.status(401).send(`Incorrect code. Attempts remaining: ${state.attemptsRemaining}`);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] OTP Bypass (medium) running at http://${HOST}:${PORT}`));
