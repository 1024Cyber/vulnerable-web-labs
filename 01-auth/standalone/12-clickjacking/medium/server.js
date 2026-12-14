/**
 * web-labs :: 01-auth :: 12-clickjacking (medium)
 *
 * No X-Frame-Options or CSP header here either — but the team added a
 * client-side "frame buster" script that's supposed to detect being
 * framed and bust out to the top window:
 *
 *   if (top !== self) { top.location = self.location; }
 *
 * The bug: this is a JAVASCRIPT defense, and JavaScript execution can
 * be disabled for a framed page from the OUTSIDE, by the framing page
 * itself, using the HTML5 iframe "sandbox" attribute WITHOUT the
 * "allow-scripts" flag (or with it but carefully scoped) — e.g.
 * <iframe sandbox="allow-forms" src="...">. A sandboxed iframe still
 * renders content and still submits forms (if "allow-forms" is set),
 * but the busting script itself never runs, so the page can be
 * clickjacked exactly as if there were no defense at all.
 *
 * This mirrors a real, recently published writeup (Feb 2026) that used
 * this exact technique against an email-change form.
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 9102;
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

// 🚨 Still no header-based protection — defense is JS-only.
app.get('/account', (req, res) => {
  const sid = req.cookies.sessionId;
  const email = sid && sessions[sid];
  if (!email) return res.status(401).send('Not logged in. Visit /simulate-victim-session first.');

  res.send(`
    <html><body style="font-family: sans-serif;">
      <script>
        // Client-side frame buster — relies on JS actually running.
        if (top !== self) { top.location = self.location; }
      </script>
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
      <p style="color: green;"><b>FLAG{clickjacking_medium_ok}</b><br>The frame-buster script never ran because the framing iframe was sandboxed without allow-scripts.</p>
    </body></html>
  `);
});

app.get('/status', (req, res) => {
  res.json(accounts['victim@company.com']);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Clickjacking - Frame Buster Bypass (medium) running at http://${HOST}:${PORT}`));
