/**
 * web-labs :: 04-ssrf :: Basic SSRF — Hard
 *
 * WebhookPing's team did it properly this time: parse the URL with the
 * standard URL class, resolve what the hostname actually means as an
 * IP address, and block the whole loopback/private/link-local range —
 * not just a couple of literal strings. Every encoding trick from the
 * medium tier is now closed. Good work... except someone also added
 * "flexible" fetching that explicitly supports `file://` URLs, for
 * attachments, and nobody applied the same host validation to that
 * code path — because a `file://` URL doesn't really have a
 * "hostname" to validate in the first place.
 *
 * 🚨 VULNERABLE: the IP/host blocklist is genuinely comprehensive for
 * http(s) URLs, but the scheme itself was never restricted. A
 * `file://` URL bypasses host validation entirely and reads from the
 * local filesystem instead of making a network request at all.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;

const PORT = process.env.PORT || 12003;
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

// ✅ FIXED for http(s) — properly parses the URL, resolves the
// hostname to a real IP via DNS, and blocks the whole relevant range,
// regardless of which textual form the IP was written in.
function isBlockedIp(ip) {
  const octets = ip.split('.').map(Number);
  if (octets.length !== 4 || octets.some(n => isNaN(n))) return false;
  const [a, b] = octets;
  if (a === 127) return true;                       // 127.0.0.0/8 (loopback)
  if (a === 0) return true;                          // 0.0.0.0/8
  if (a === 10) return true;                         // 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true;   // 172.16.0.0/12
  if (a === 192 && b === 168) return true;            // 192.168.0.0/16
  if (a === 169 && b === 254) return true;            // 169.254.0.0/16 (link-local / cloud metadata)
  return false;
}

async function fetchHttpSafely(url) {
  const parsed = new URL(url);
  const { address } = await dns.lookup(parsed.hostname);
  if (isBlockedIp(address)) {
    throw Object.assign(new Error('blocked: internal hosts are not allowed'), { blocked: true });
  }
  return fetch(url);
}

// 🚨 VULNERABLE — "flexible" fetching added for file attachments.
// file:// URLs skip host validation entirely, since the function above
// is only ever called for the http(s) branch below.
app.post('/webhook-test', async (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return res.status(400).json({ error: 'invalid URL' });
  }

  try {
    if (parsed.protocol === 'file:') {
      // 🚨 no host/IP validation applies to this branch at all
      const filePath = decodeURIComponent(parsed.pathname);
      const content = fs.readFileSync(filePath, 'utf8');
      return res.json({ status: 200, body: content.slice(0, 3000) });
    }

    const r = await fetchHttpSafely(url);
    const body = await r.text();
    res.json({ status: r.status, body: body.slice(0, 3000) });
  } catch (e) {
    if (e.blocked) return res.status(403).json({ error: e.message });
    res.status(502).json({ error: 'fetch failed', detail: e.message });
  }
});

// Still here, still not linked anywhere — but every encoding trick
// from the medium tier is now genuinely blocked (DNS-resolved IP range
// check). This route is a dead end now; the real bypass is elsewhere.
app.get('/internal/admin-panel', (req, res) => {
  res.send(`
    <h1>🔒 Internal Admin Panel</h1>
    <p>This panel is not meant to be internet-accessible.</p>
  `);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[WebhookPing] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[WebhookPing] Visit http://localhost:' + PORT + ' to begin.\n');
});
