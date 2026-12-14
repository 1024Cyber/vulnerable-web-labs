/**
 * web-labs :: 03-xss :: JSON/JS-Context Injection — Easy
 *
 * StateSync — a dashboard that bootstraps client-side JS with your
 * current settings, embedded as JSON inside an inline `<script>` tag:
 * `window.__STATE__ = {JSON.stringify(...)}`. This is an extremely
 * common real pattern for modern JS-framework apps (React/Vue/etc.
 * "hydration" state is bootstrapped exactly this way constantly).
 *
 * The specific, well-documented bug here is different from Lab 1
 * Hard's string-concatenation breakout: `JSON.stringify()` correctly
 * escapes quotes and backslashes — the JSON itself is perfectly valid.
 * The problem is that `JSON.stringify()` does NOT escape the `/`
 * character, so a string value containing the literal text
 * `</script>` closes the surrounding HTML `<script>` element early,
 * HTML parser rules apply before any JavaScript ever runs — properly
 * escaped JSON doesn't protect you from that at all.
 *
 * Testability note: same jsdom "admin bot" pattern as the other XSS
 * labs — see Lab 1 Easy's README for why.
 *
 * 🚨 VULNERABLE: no escaping of `</script>` in the JSON embedded
 * inside the inline bootstrap script.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { JSDOM } = require('jsdom');
const tough = require('tough-cookie');
const crypto = require('crypto');

const PORT = process.env.PORT || 11501;
const HOST = process.env.HOST || '0.0.0.0';

const ADMIN_SECRET = 'admin-' + crypto.randomBytes(8).toString('hex');
let solved = false;
let lastExfil = null;
let username = 'Guest';

const app = express();
app.use(express.urlencoded({ extended: true }));

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — StateSync</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#141820;color:#dde4ec}
    .wrap{max-width:680px;margin:40px auto;padding:0 16px}
    .card{background:#1d2330;border:1px solid #333e52;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    input{padding:8px 10px;background:#141820;border:1px solid #333e52;color:#dde4ec;border-radius:4px;width:70%;box-sizing:border-box}
    button{padding:8px 16px;background:#4a6cf7;border:1px solid #6b87f9;color:#fff;border-radius:4px;cursor:pointer}
    a{color:#8aa3fb}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('StateSync', `
    <div class="card">
      <h1>⚙️ StateSync</h1>
      <p style="color:#8ba3bf">Set your display name.</p>
      <form method="POST" action="/set-username">
        <input name="username" placeholder="Your name">
        <button>Save</button>
      </form>
      <p><a href="/dashboard">View dashboard →</a></p>
      <p style="color:#8ba3bf;font-size:0.9em"><a href="/flag-for-review">Flag for moderator review</a>.</p>
    </div>
  `));
});

app.post('/set-username', (req, res) => {
  username = (req.body && req.body.username) || 'Guest';
  res.redirect('/dashboard');
});

// 🚨 VULNERABLE — JSON.stringify() escapes quotes correctly, but not
// the "/" character, so a value containing "</script>" breaks out of
// this inline script element entirely.
app.get('/dashboard', (req, res) => {
  const state = JSON.stringify({ username });
  res.send(page('Dashboard', `
    <div class="card">
      <h1>Dashboard</h1>
      <p>Welcome back!</p>
      <p><a href="/">← back</a></p>
    </div>
    <script>
      window.__STATE__ = ${state};
      console.log('loaded state for', window.__STATE__.username);
    </script>
  `));
});

app.get('/flag-for-review', (req, res) => {
  res.json({ status: 'queued', message: 'A moderator will review the dashboard shortly.' });
  visitAsAdmin(`http://localhost:${PORT}/dashboard`).catch((e) => console.log('[bot error]', e.message));
});

async function visitAsAdmin(url) {
  const jar = new tough.CookieJar();
  jar.setCookieSync(`admin_session=${ADMIN_SECRET}`, url);
  const dom = await JSDOM.fromURL(url, {
    runScripts: 'dangerously',
    resources: 'usable',
    cookieJar: jar,
    beforeParse(window) {
      window.fetch = (input, init) => {
        const resolved = new URL(input, window.location.href).href;
        return fetch(resolved, init);
      };
    },
  });
  await new Promise((r) => setTimeout(r, 1500));
  dom.window.close();
}

app.get('/exfil', (req, res) => {
  const data = req.query.stolen || req.query.data || '';
  lastExfil = String(data).slice(0, 500);
  console.log('[exfil received]', lastExfil);
  if (!solved && lastExfil.includes(ADMIN_SECRET)) solved = true;
  res.json({ status: 'logged' });
});

app.get('/check-solve', (req, res) => {
  res.json({ solved, flag: solved ? 'FLAG{json_context_script_breakout_easy_ok}' : null, last_exfil_seen: lastExfil });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[StateSync] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[StateSync] Visit http://localhost:' + PORT + ' to begin.\n');
});
