/**
 * web-labs :: 03-xss :: Reflected XSS — Hard
 *
 * ReflectWave's team learned their lesson from the medium-tier report —
 * the search results page now properly HTML-entity-encodes the query
 * before writing it into the body. That part really is fixed.
 *
 * But while fixing it, they also shipped a new feature: a small inline
 * analytics snippet that logs the search term client-side. It reuses
 * the same `q` value — but drops it into a JS string literal instead of
 * HTML, with no JS-string escaping at all. HTML-escaping a value says
 * nothing about whether it's safe for a *different* context.
 *
 * Testability note: same jsdom "admin bot" pattern as the other tiers —
 * see the easy tier's README for why.
 *
 * 🚨 VULNERABLE: the analytics `<script>` block interpolates `q` as a
 * raw JS string literal — a `"` in the input breaks out of the string.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { JSDOM } = require('jsdom');
const tough = require('tough-cookie');
const crypto = require('crypto');

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PORT = process.env.PORT || 11003;
const HOST = process.env.HOST || '0.0.0.0';

const ADMIN_SECRET = 'admin-' + crypto.randomBytes(8).toString('hex');
let solved = false;
let lastExfil = null;

const app = express();
app.use(express.urlencoded({ extended: true }));

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — ReflectWave</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#0d1117;color:#c9d1d9}
    .wrap{max-width:680px;margin:40px auto;padding:0 16px}
    .card{background:#161b22;border:1px solid #30363d;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    input{padding:8px 10px;background:#0d1117;border:1px solid #30363d;color:#c9d1d9;border-radius:4px;width:60%}
    button{padding:8px 16px;background:#238636;border:1px solid #2ea043;color:#fff;border-radius:4px;cursor:pointer}
    a{color:#58a6ff}
    .flag{background:#0f2d1a;border:1px solid #2ea043;border-radius:6px;padding:14px;font-family:monospace;color:#3fb950;margin:12px 0}
    .hint{background:#132436;border:1px solid #1e3a5f;border-radius:4px;padding:8px 12px;font-size:0.85em;color:#8ba3bf}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('ReflectWave', `
    <div class="card">
      <h1>🔎 ReflectWave Search</h1>
      <form action="/search" method="GET">
        <input name="q" placeholder="Search anything...">
        <button>Search</button>
      </form>
    </div>
    <div class="card">
      <h2>Found a bug?</h2>
      <p style="color:#8ba3bf">Our security team reviews reported links. <a href="/report-to-admin">Report a URL →</a></p>
    </div>
  `));
});

// ✅ FIXED — body content is properly HTML-entity-encoded now.
// 🚨 STILL VULNERABLE — the exact same raw `q` is also interpolated,
// unescaped, into an inline <script> block for "analytics" — a
// completely different context that HTML-escaping doesn't protect.
app.get('/search', (req, res) => {
  const raw = req.query.q || '';
  const safeForHtml = escapeHtml(raw);
  res.send(page('Search Results', `
    <div class="card">
      <h1>Search Results</h1>
      <div id="results">You searched for: ${safeForHtml}</div>
      <p><a href="/">← back</a></p>
    </div>
    <script>
      // internal analytics — logs the raw search term
      var lastQuery = "${raw}";
      console.log("search:", lastQuery);
    </script>
  `));
});

app.get('/report-to-admin', (req, res) => {
  res.send(page('Report a URL', `
    <div class="card">
      <h1>Report a URL for security review</h1>
      <p style="color:#8ba3bf">An admin will open your link in an authenticated browser session shortly.</p>
      <form method="POST" action="/report-to-admin">
        <input name="url" placeholder="http://localhost:${PORT}/search?q=..." style="width:90%">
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

// Where a successful payload exfiltrates the admin's cookie to.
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
    flag: solved ? 'FLAG{reflected_xss_hard_ok}' : null,
    last_exfil_seen: lastExfil,
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ReflectWave] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[ReflectWave] Visit http://localhost:' + PORT + ' to begin.\n');
});
