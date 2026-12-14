/**
 * web-labs :: 04-ssrf :: Basic SSRF — Medium
 *
 * WebhookPing's team added a blocklist after the easy-tier report:
 * reject the URL if its hostname is literally "localhost" or
 * "127.0.0.1". Looks like a fix — but IPv4 addresses have several
 * other valid textual representations the blocklist never considered.
 *
 * 🚨 VULNERABLE: the blocklist checks the RAW URL text for a couple of
 * known-bad substrings instead of properly parsing the URL first and
 * checking the resulting hostname. (For what it's worth: if this code
 * used `new URL(url).hostname` and checked THAT, decimal/octal/hex
 * forms would already be caught for free — the WHATWG URL parser
 * itself normalizes all of them to the canonical dotted-decimal form.
 * The bug here isn't "the encoding defeats IP parsing" so much as
 * "nobody parsed the URL as a URL at all before checking it.")
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 12002;
const HOST = process.env.HOST || '0.0.0.0';

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — WebhookPing</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#0d1b12;color:#d4ecd9}
    .wrap{max-width:720px;margin:40px auto;padding:0 16px}
    .card{background:#122b1c;border:1px solid #1f4a30;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    input{padding:8px 10px;background:#0d1b12;border:1px solid #1f4a30;color:#d4ecd9;border-radius:4px;width:70%;box-sizing:border-box}
    button{padding:8px 16px;background:#2e9e5b;border:1px solid #3fc374;color:#fff;border-radius:4px;cursor:pointer}
    a{color:#6fd99a}
    pre{background:#0d1b12;border:1px solid #1f4a30;padding:12px;border-radius:4px;overflow-x:auto;font-size:0.85em;white-space:pre-wrap;word-break:break-all}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('WebhookPing', `
    <div class="card">
      <h1>🪝 WebhookPing</h1>
      <p style="color:#8ba3bf">Test your webhook endpoint before you wire it into a real integration.</p>
      <form method="POST" action="/webhook-test">
        <input name="url" placeholder="https://your-webhook-endpoint.example.com/hook">
        <button>Test it</button>
      </form>
    </div>
  `));
});

// 🚨 VULNERABLE — checks the raw, unparsed URL text for known-bad
// substrings. Never actually parses it as a URL at all.
function looksBlocked(rawUrl) {
  const u = rawUrl.toLowerCase();
  return u.includes('localhost') || u.includes('127.0.0.1') || u.includes('0.0.0.0');
}

app.post('/webhook-test', async (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });

  if (looksBlocked(url)) {
    return res.status(403).json({ error: 'blocked: internal hosts are not allowed' });
  }

  try {
    const r = await fetch(url);
    const body = await r.text();
    res.json({ status: r.status, body: body.slice(0, 3000) });
  } catch (e) {
    res.status(502).json({ error: 'fetch failed', detail: e.message });
  }
});

// Not linked anywhere. Not meant to be reachable from outside.
app.get('/internal/admin-panel', (req, res) => {
  res.send(`
    <h1>🔒 Internal Admin Panel</h1>
    <p>This panel is not meant to be internet-accessible — it's only
    supposed to be reachable from inside the private network.</p>
    <p>FLAG{basic_ssrf_medium_ok}</p>
  `);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[WebhookPing] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[WebhookPing] Visit http://localhost:' + PORT + ' to begin.\n');
});
