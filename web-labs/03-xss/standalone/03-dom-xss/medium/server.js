/**
 * web-labs :: 03-xss :: DOM-based XSS — Medium
 *
 * WelcomeHub's frontend team added a client-side filter after the
 * easy-tier report: strip the substring "onload" (case-insensitive)
 * from the fragment value before writing it into the page. This is a
 * CLIENT-SIDE fix for a CLIENT-SIDE bug — no server code changed at
 * all, because none of this ever touches the server.
 *
 * Testability note: same jsdom "admin bot" pattern as the easy tier —
 * see that README for why, and for the important `<script>`-via-
 * innerHTML gotcha.
 *
 * 🚨 VULNERABLE: the filter only knows about one event name. Plenty of
 * HTML elements fire other events automatically with zero interaction.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { JSDOM } = require('jsdom');
const tough = require('tough-cookie');
const crypto = require('crypto');

const PORT = process.env.PORT || 11202;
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
      // 🚨 client-side blacklist — strips one event name, case-insensitively.
      function weakFilter(input) {
        return input.replace(/onload/gi, '');
      }
      var name = weakFilter(decodeURIComponent(location.hash.slice(1)) || 'Guest');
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
    flag: solved ? 'FLAG{dom_xss_medium_ok}' : null,
    last_exfil_seen: lastExfil,
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[WelcomeHub] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[WelcomeHub] Visit http://localhost:' + PORT + ' to begin.\n');
});
