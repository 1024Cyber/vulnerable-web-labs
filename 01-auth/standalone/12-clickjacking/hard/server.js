/**
 * web-labs :: 01-auth :: 12-clickjacking (hard)
 *
 * The main /account page is genuinely fixed: real X-Frame-Options and
 * a proper CSP frame-ancestors directive, applied via a global
 * middleware — no sandboxed-iframe trick gets around a real header,
 * since headers are enforced by the browser regardless of whether any
 * JS in the framed page runs at all.
 *
 * The remaining bug: this app also ships /account-legacy — an older,
 * simplified version of the same account page (kept around for an old
 * mobile client that hasn't updated yet) that performs the exact same
 * delete-account action, but was written before the frame-protection
 * middleware existed and was never migrated onto it. Real apps
 * accumulate exactly this kind of drift: a security header applied
 * globally usually still needs every individual route/blueprint/legacy
 * endpoint to actually be wired into it, and old, rarely-touched routes
 * are the most likely to be missed.
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 9103;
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

// ✅ Frame protection middleware — applied to the modern route only.
function frameProtection(req, res, next) {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
  next();
}

app.get('/account', frameProtection, (req, res) => {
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

// 🚨 Legacy route — same sensitive action, frameProtection middleware
// was never added here.
app.get('/account-legacy', (req, res) => {
  const sid = req.cookies.sessionId;
  const email = sid && sessions[sid];
  if (!email) return res.status(401).send('Not logged in. Visit /simulate-victim-session first.');

  res.send(`
    <html><body style="font-family: sans-serif;">
      <h1>Account Settings (legacy view)</h1>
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
      <p style="color: green;"><b>FLAG{clickjacking_hard_ok}</b><br>The modern /account route is protected — you framed /account-legacy instead, which performs the same action with no protection at all.</p>
    </body></html>
  `);
});

app.get('/status', (req, res) => {
  res.json(accounts['victim@company.com']);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Clickjacking - Unprotected Legacy Route (hard) running at http://${HOST}:${PORT}`));
