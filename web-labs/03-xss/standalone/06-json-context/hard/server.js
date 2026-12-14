/**
 * web-labs :: 03-xss :: JSON/JS-Context Injection — Hard
 *
 * StateSync properly fixed the script-breakout this time: a
 * case-insensitive regex strips any `</script` sequence, whatever
 * capitalization it uses. The inline bootstrap script is genuinely
 * safe now.
 *
 * But StateSync also added a "quick rename" widget on the dashboard —
 * a text input pre-filled with your current username, for one-click
 * editing. That widget reuses the SAME raw `username` value, dropped
 * directly into an HTML `value="..."` attribute, with no escaping at
 * all. Nobody connected "we fixed the XSS in the bootstrap script" to
 * "...but the exact same value appears a second time, somewhere else
 * on the same page, through a completely different code path."
 *
 * 🚨 VULNERABLE: the rename widget's `value` attribute is built via
 * raw string interpolation, with zero HTML-attribute escaping.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { JSDOM } = require('jsdom');
const tough = require('tough-cookie');
const crypto = require('crypto');

const PORT = process.env.PORT || 11503;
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

// ✅ FIXED — case-insensitive, closes the medium tier's gap entirely.
function stripScriptClose(json) {
  return json.replace(/<\/script/gi, '');
}

app.get('/dashboard', (req, res) => {
  const state = stripScriptClose(JSON.stringify({ username }));
  res.send(page('Dashboard', `
    <div class="card">
      <h1>Dashboard</h1>
      <p>Welcome back!</p>
      <p><a href="/">← back</a></p>
    </div>
    <div class="card">
      <h2>Quick rename</h2>
      <form method="POST" action="/set-username">
        <input name="username" value="${username}">
        <button>Save</button>
      </form>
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
  res.json({ solved, flag: solved ? 'FLAG{json_context_attribute_reuse_hard_ok}' : null, last_exfil_seen: lastExfil });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[StateSync] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[StateSync] Visit http://localhost:' + PORT + ' to begin.\n');
});
