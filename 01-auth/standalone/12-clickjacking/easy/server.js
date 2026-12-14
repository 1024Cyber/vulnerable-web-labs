/**
 * web-labs :: 01-auth :: 12-clickjacking (easy)
 *
 * The account settings page (with a one-click "delete my account"
 * button) sends no X-Frame-Options and no Content-Security-Policy
 * frame-ancestors directive at all. Any site on the internet can embed
 * it in an invisible iframe and trick a logged-in victim into clicking
 * through to a real, state-changing action while believing they're
 * clicking something else entirely.
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 9101;
const HOST = process.env.HOST || '0.0.0.0';

const accounts = { 'victim@company.com': { deleted: false } };
const sessions = {};

const app = express();
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));

app.get('/simulate-victim-session', (req, res) => {
  const sid = crypto.randomBytes(8).toString('hex');
  sessions[sid] = 'victim@company.com';
  res.cookie('sessionId', sid, { httpOnly: false });
  res.redirect('/account');
});

// 🚨 No X-Frame-Options / CSP frame-ancestors set on this response at all.
app.get('/account', (req, res) => {
  const sid = req.cookies.sessionId;
  const email = sid && sessions[sid];
  if (!email) return res.status(401).send('Not logged in. Visit /simulate-victim-session first.');

  res.send(`
    <html><body style="font-family: sans-serif;">
      <h1>Account Settings</h1>
      <p>Logged in as: ${email}</p>
      <form method="POST" action="/account/delete">
        <button type="submit" style="padding:12px 24px; font-size:16px; background:#c00; color:white; border:none;">
          Delete My Account
        </button>
      </form>
    </body></html>
  `);
});

app.post('/account/delete', (req, res) => {
  const sid = req.cookies.sessionId;
  const email = sid && sessions[sid];
  if (!email) return res.status(401).send('Not logged in.');

  accounts[email].deleted = true;
  res.send(`
    <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
      <h1>Account Deleted</h1>
      <p style="color: green;"><b>FLAG{clickjacking_easy_ok}</b><br>The delete-account click landed through a framed overlay, with no frame protection stopping it.</p>
    </body></html>
  `);
});

app.get('/status', (req, res) => {
  res.json(accounts['victim@company.com']);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Clickjacking (easy) running at http://${HOST}:${PORT}`));
