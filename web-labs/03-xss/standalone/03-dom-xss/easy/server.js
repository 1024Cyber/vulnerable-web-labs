/**
 * web-labs :: 03-xss :: DOM-based XSS — Easy
 *
 * WelcomeHub — a page that greets you by name, reading the name
 * entirely client-side from the URL fragment (`location.hash`) and
 * writing it straight into the page via innerHTML.
 *
 * This is a genuinely different bug class from Lab 1/2's reflected and
 * stored XSS: the fragment is NEVER sent to the server at all (that's
 * fundamental to how URL fragments work) — the server has no idea what
 * name you're "greeting". The entire vulnerable data flow — source
 * (location.hash) to sink (innerHTML) — happens inside the browser's
 * own JavaScript. Burp's proxy, server logs, and WAFs are all blind to
 * this payload; it only shows up in the page's client-side source.
 *
 * Testability note: same jsdom "admin bot" pattern as Labs 1/2. The
 * bot navigates to the exact URL you submit, hash included — jsdom
 * fully implements `window.location.hash` the same way a real browser
 * does (set client-side on navigation, never transmitted in the HTTP
 * request).
 *
 * 🚨 VULNERABLE: the inline script writes `location.hash` into
 * `innerHTML` with no encoding at all.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { JSDOM } = require('jsdom');
const tough = require('tough-cookie');
const crypto = require('crypto');

const PORT = process.env.PORT || 11201;
const HOST = process.env.HOST || '0.0.0.0';

const ADMIN_SECRET = 'admin-' + crypto.randomBytes(8).toString('hex');
let solved = false;
let lastExfil = null;

const app = express();
app.use(express.urlencoded({ extended: true }));

function wrap(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — WelcomeHub</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#0b1d26;color:#d8ecf2}
    .wrap{max-width:680px;margin:40px auto;padding:0 16px}
    .card{background:#102b38;border:1px solid #1f4a5c;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    input{padding:8px 10px;background:#0b1d26;border:1px solid #1f4a5c;color:#d8ecf2;border-radius:4px;width:60%}
    button{padding:8px 16px;background:#17a2b8;border:1px solid #20c6de;color:#fff;border-radius:4px;cursor:pointer}
    a{color:#5ec2e6}
    .hint{background:#0d2430;border:1px solid #1f4a5c;border-radius:4px;padding:8px 12px;font-size:0.85em;color:#8ba3bf}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(wrap('WelcomeHub', `
    <div class="card">
      <h1>👋 WelcomeHub</h1>
      <p style="color:#8ba3bf">Get a personalized welcome link to share.</p>
      <form action="/welcome" method="GET" onsubmit="event.preventDefault(); location = '/welcome#' + encodeURIComponent(document.getElementById('n').value)">
        <input id="n" placeholder="Your name">
        <button>Get my link</button>
      </form>
    </div>
    <div class="card">
      <p style="color:#8ba3bf;font-size:0.9em">Found a bug? <a href="/report-to-admin">Report a URL for review →</a></p>
    </div>
  `));
});

// 🚨 VULNERABLE — everything here is client-side. The server just
// serves this exact same static page no matter what's in the fragment,
// because the server never sees the fragment at all.
app.get('/welcome', (req, res) => {
  res.send(wrap('Welcome', `
    <div class="card">
      <h1 id="greeting">Welcome!</h1>
      <p><a href="/">← back</a></p>
    </div>
    <script>
      var name = decodeURIComponent(location.hash.slice(1)) || 'Guest';
      document.getElementById('greeting').innerHTML = 'Hello, ' + name + '!';
    </script>
  `));
});

app.get('/report-to-admin', (req, res) => {
  res.send(wrap('Report a URL', `
    <div class="card">
      <h1>Report a URL for security review</h1>
      <p style="color:#8ba3bf">An admin will open your link in an authenticated browser session shortly.</p>
      <form method="POST" action="/report-to-admin">
        <input name="url" placeholder="http://localhost:${PORT}/welcome#..." style="width:90%">
        <button>Submit</button>
      </form>
      <p class="hint">curl: <code>curl -X POST http://localhost:${PORT}/report-to-admin --data-urlencode "url=&lt;your crafted URL&gt;"</code></p>
    </div>
  `));
});

app.post('/report-to-admin', (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });
  res.json({ status: 'queued', message: 'An admin will review this link shortly.' });
  visitAsAdmin(url).catch(e => console.log('[bot error]', e.message));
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
  await new Promise(r => setTimeout(r, 1500));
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
  res.json({
    solved,
    flag: solved ? 'FLAG{dom_xss_easy_ok}' : null,
    last_exfil_seen: lastExfil,
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[WelcomeHub] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[WelcomeHub] Visit http://localhost:' + PORT + ' to begin.\n');
});
