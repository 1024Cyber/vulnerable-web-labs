/**
 * web-labs :: 04-ssrf :: Allowlist Bypass — Medium
 *
 * PartnerSync's team fixed the substring bug: now they extract the
 * actual host from the URL before comparing it. The catch is they
 * wrote their own extraction logic by hand instead of using the
 * standard URL parser — and their version doesn't understand
 * userinfo (the optional `user:pass@` part of a URL's authority
 * section) the same way the real HTTP client does.
 *
 * 🚨 VULNERABLE: hand-rolled host extraction disagrees with the real
 * URL parser the actual request goes through — a classic
 * double-parsing bug. (This app uses Node's lower-level `http`/`https`
 * modules to make the outbound request rather than native `fetch()` —
 * realistic for plenty of real codebases, especially ones predating
 * `fetch()` landing in Node, and relevant here because `fetch()` itself
 * actually refuses to construct a request from a URL containing
 * embedded credentials as a built-in safety measure. `http.request()`
 * has no such restriction — it just treats the `user:pass@` part as
 * Basic Auth credentials and connects to whatever host follows it.)
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');
const https = require('https');

const PORT = process.env.PORT || 12102;
const HOST = process.env.HOST || '0.0.0.0';
const TRUSTED_HOST = 'partner-api.example.com';

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — PartnerSync</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#1a1420;color:#ecdff5}
    .wrap{max-width:720px;margin:40px auto;padding:0 16px}
    .card{background:#241b2e;border:1px solid #42304f;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    input{padding:8px 10px;background:#1a1420;border:1px solid #42304f;color:#ecdff5;border-radius:4px;width:70%;box-sizing:border-box}
    button{padding:8px 16px;background:#9b5de5;border:1px solid #b983f0;color:#fff;border-radius:4px;cursor:pointer}
    a{color:#c89bf0}
    code{background:#1a1420;padding:1px 5px;border-radius:3px}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('PartnerSync', `
    <div class="card">
      <h1>🔗 PartnerSync</h1>
      <p style="color:#8ba3bf">Syncs data with our one trusted integration partner —
      requests are only allowed to <code>${TRUSTED_HOST}</code>.</p>
      <form method="POST" action="/sync-data">
        <input name="url" placeholder="https://${TRUSTED_HOST}/...">
        <button>Sync</button>
      </form>
    </div>
  `));
});

// 🚨 VULNERABLE — hand-rolled host extraction. Splits on "://" then
// takes everything up to the first "/", then strips off anything after
// the first ":" assuming that's just a port. It never considers that
// an "@" earlier in that segment means everything before it is
// userinfo (credentials), not part of the host at all.
function extractHost(rawUrl) {
  return rawUrl.split('://')[1].split('/')[0].split(':')[0];
}

function isAllowed(rawUrl) {
  return extractHost(rawUrl) === TRUSTED_HOST;
}

function fetchViaHttpClient(rawUrl) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(rawUrl);
    const client = parsed.protocol === 'https:' ? https : http;
    const reqOpts = {
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.pathname + parsed.search,
      auth: parsed.username ? `${decodeURIComponent(parsed.username)}:${decodeURIComponent(parsed.password)}` : undefined,
    };
    const req = client.get(reqOpts, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
  });
}

app.post('/sync-data', async (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });

  if (!isAllowed(url)) {
    return res.status(403).json({ error: `blocked: only ${TRUSTED_HOST} is allowed` });
  }

  try {
    const r = await fetchViaHttpClient(url);
    res.json({ status: r.status, body: r.body.slice(0, 3000) });
  } catch (e) {
    res.status(502).json({ error: 'fetch failed', detail: e.message });
  }
});

// Not linked anywhere. Not meant to be reachable from outside.
app.get('/internal/admin-panel', (req, res) => {
  res.send(`
    <h1>🔒 Internal Admin Panel</h1>
    <p>This panel is not meant to be internet-accessible.</p>
    <p>FLAG{allowlist_bypass_medium_ok}</p>
  `);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[PartnerSync] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[PartnerSync] Visit http://localhost:' + PORT + ' to begin.\n');
});
