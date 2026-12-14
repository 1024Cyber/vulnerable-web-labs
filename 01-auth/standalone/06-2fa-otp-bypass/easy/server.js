/**
 * web-labs :: 01-auth :: 06-2fa-otp-bypass (easy)
 *
 * The username/password step is real. The OTP step is real too — the
 * server genuinely checks the code. The bug is what happens AFTER:
 * /verify-otp just returns a JSON verdict, it never records anywhere
 * server-side that this session actually passed 2FA. The separate
 * /complete-login step that actually grants access just trusts a
 * client-supplied "otpVerified" flag in the request body — it never
 * checks whether verification genuinely happened.
 *
 * This matches a real $10K bug bounty finding (OliveX, 2025): the
 * backend trusted that "if you're here, you must've done what you
 * were supposed to before" — the exact assumption this lab breaks.
 * It also matches several documented reports of OTP flows where
 * changing a JSON response/request field (Burp match-and-replace)
 * skips verification outright.
 */

const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 8501;
const HOST = process.env.HOST || '0.0.0.0';

const USERS = { jdoe: { password: 'letmein' } };
const pendingOtps = {}; // username -> code (for genuine verification only)

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (USERS[username] && USERS[username].password === password) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    pendingOtps[username] = code;
    console.log(`[OTP] username=${username} code=${code}`); // "SMS" — visible here for testing the legit flow
    return res.send(`
      <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
        <h1>Enter your 2FA code</h1>
        <p>A code was "sent" to ${username} (check the server console if you want to test the normal flow).</p>
        <form method="POST" action="/verify-otp">
          <input type="hidden" name="username" value="${username}">
          <input type="text" name="otp" placeholder="4-digit code">
          <button type="submit">Verify</button>
        </form>
      </body></html>
    `);
  }
  res.status(401).send('Invalid credentials. (Hint: jdoe / letmein). <a href="/login">Back</a>');
});

// Genuinely checks the code — but the result isn't recorded anywhere
// server-side beyond this response.
app.post('/verify-otp', (req, res) => {
  const { username, otp } = req.body || {};
  const correct = pendingOtps[username] && pendingOtps[username] === otp;

  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>${correct ? 'Code verified' : 'Incorrect code'}</h1>
      <form method="POST" action="/complete-login">
        <input type="hidden" name="username" value="${username}">
        <input type="hidden" name="otpVerified" value="${correct}">
        <button type="submit">Continue to dashboard</button>
      </form>
    </body></html>
  `);
});

// 🚨 VULNERABLE — trusts the client-supplied otpVerified flag directly,
// never checks any server-side record of actual verification.
app.post('/complete-login', (req, res) => {
  const { username, otpVerified } = req.body || {};
  if (!USERS[username]) return res.status(401).send('Unknown user.');

  if (otpVerified === 'true' || otpVerified === true) {
    return res.send(`
      <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
        <h1>Welcome, ${username}</h1>
        <p style="color: green;"><b>FLAG{otp_bypass_easy_ok}</b><br>You reached the dashboard by claiming otpVerified=true without ever passing (or even attempting) the real check.</p>
      </body></html>
    `);
  }
  res.status(401).send('2FA not verified. <a href="/login">Back</a>');
});

app.listen(PORT, HOST, () => console.log(`[web-labs] OTP Bypass (easy) running at http://${HOST}:${PORT}`));
