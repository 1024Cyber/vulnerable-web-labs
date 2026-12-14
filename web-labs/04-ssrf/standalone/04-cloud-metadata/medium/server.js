/**
 * web-labs :: 04-ssrf :: Cloud Metadata SSRF — Medium
 *
 * CloudNotes' ops team heard about metadata SSRF and did the right
 * real-world thing: they upgraded the simulated metadata service to
 * require a session token, mirroring AWS's actual IMDSv2 defense
 * (introduced 2019, specifically to kill exactly the easy-tier attack).
 * You now have to PUT to a token endpoint first, then include that
 * token on every subsequent request.
 *
 * The catch: CloudNotes also upgraded its link-preview feature into a
 * full "Custom Request Tester" — letting you set the HTTP method and
 * custom headers, not just a URL. That's a genuinely common, useful
 * real feature (API testing tools need exactly this) — and it means an
 * attacker can perform the ENTIRE token-acquisition dance through the
 * SSRF vector itself: PUT for a token, then GET with it.
 *
 * This is a real, documented nuance: IMDSv2 meaningfully raises the bar
 * against *simple* SSRF (attacker controls only a URL, GET-only) — but
 * doesn't fully protect against SSRF where the attacker also controls
 * HTTP method and headers.
 *
 * 🚨 VULNERABLE: the request-tester feature lets the caller set
 * method + headers freely, which is enough to complete IMDSv2's full
 * token handshake through the SSRF.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');
const crypto = require('crypto');

const PORT = process.env.PORT || 12302;
const HOST = process.env.HOST || '0.0.0.0';
const METADATA_PORT = 19302;
const ROLE_NAME = 'CloudNotesInstanceRole';

// ─── Simulated cloud instance metadata service (IMDSv2-style) ──────────────
const validTokens = new Set();

const metaApp = express();

metaApp.put('/latest/api/token', (req, res) => {
  const token = crypto.randomBytes(16).toString('hex');
  validTokens.add(token);
  setTimeout(() => validTokens.delete(token), 60_000); // expires after 60s, like the real thing
  res.type('text/plain').send(token);
});

function requireToken(req, res, next) {
  const token = req.headers['x-metadata-token'];
  if (!token || !validTokens.has(token)) {
    return res.status(401).send('token required — PUT /latest/api/token first');
  }
  next();
}

metaApp.get('/latest/meta-data/iam/security-credentials/', requireToken, (req, res) => {
  res.type('text/plain').send(ROLE_NAME);
});

metaApp.get(`/latest/meta-data/iam/security-credentials/${ROLE_NAME}`, requireToken, (req, res) => {
  res.json({
    Code: 'Success',
    LastUpdated: new Date().toISOString(),
    Type: 'AWS-HMAC',
    AccessKeyId: 'ASIAFAKEACCESSKEYID02',
    SecretAccessKey: 'fake+secret+access+key+for+lab+use+only',
    Token: 'FLAG{cloud_metadata_imdsv2_bypass_medium_ok}',
    Expiration: new Date(Date.now() + 3600_000).toISOString(),
  });
});

http.createServer(metaApp).listen(METADATA_PORT, '127.0.0.1', () => {
  console.log(`[CloudNotes] (simulated IMDSv2-style metadata service listening on 127.0.0.1:${METADATA_PORT})`);
});

// ─── CloudNotes main app ─────────────────────────────────────────────────────
const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — CloudNotes</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#101820;color:#dce8ee}
    .wrap{max-width:720px;margin:40px auto;padding:0 16px}
    .card{background:#182530;border:1px solid #2c4356;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    input,select,textarea{padding:8px 10px;background:#101820;border:1px solid #2c4356;color:#dce8ee;border-radius:4px;box-sizing:border-box;width:100%;margin-bottom:8px;font-family:inherit}
    button{padding:8px 16px;background:#2176ae;border:1px solid #3a97d4;color:#fff;border-radius:4px;cursor:pointer}
    a{color:#6fb8e0}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('CloudNotes', `
    <div class="card">
      <h1>☁️ CloudNotes — Custom Request Tester</h1>
      <p style="color:#8ba3bf">Test an outbound HTTP request — set the method, URL, and headers.</p>
      <form method="POST" action="/webhook-test">
        <select name="method"><option>GET</option><option>POST</option><option>PUT</option></select>
        <input name="url" placeholder="https://example.com">
        <textarea name="headers" rows="2" placeholder='{"X-Example": "value"}'></textarea>
        <button>Send</button>
      </form>
    </div>
  `));
});

// 🚨 VULNERABLE — attacker controls method, url, AND headers.
app.post('/webhook-test', async (req, res) => {
  const { url, method, headers } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });

  let parsedHeaders = {};
  try {
    if (headers) parsedHeaders = JSON.parse(headers);
  } catch {
    return res.status(400).json({ error: 'headers must be valid JSON' });
  }

  try {
    const r = await fetch(url, { method: method || 'GET', headers: parsedHeaders });
    const body = await r.text();
    res.json({ status: r.status, body: body.slice(0, 3000) });
  } catch (e) {
    res.status(502).json({ error: 'fetch failed', detail: e.message });
  }
});

app.listen(PORT, HOST, () => {
  console.log(`\n[CloudNotes] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[CloudNotes] Visit http://localhost:' + PORT + ' to begin.\n');
});
