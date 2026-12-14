/**
 * web-labs :: 04-ssrf :: Cloud Metadata SSRF — Easy
 *
 * CloudNotes — a notes app running on a cloud VM, with a "preview a
 * link" feature that fetches a URL server-side and shows you the
 * response. Classic SSRF source, same as Lab 1 — except this time the
 * target isn't some internal admin panel. It's the cloud instance
 * metadata service.
 *
 * Every major cloud provider runs an internal-only HTTP service on
 * every VM, reachable only from that VM itself, that hands out
 * configuration data and — critically — temporary IAM credentials for
 * whatever role is attached to the instance. On AWS it's historically
 * lived at the link-local address 169.254.169.254. SSRF reaching that
 * address is one of the single most damaging SSRF variants that
 * exists: it doesn't just leak internal data, it can hand an attacker
 * live cloud credentials to the instance's entire permission set.
 *
 * (This lab simulates the metadata service on localhost rather than
 * the real 169.254.169.254 — that's a link-local address that needs
 * explicit OS-level interface configuration to bind, which isn't
 * something a portable local lab should ask you to set up. The
 * mechanics are otherwise faithful to the real thing.)
 *
 * 🚨 VULNERABLE: /webhook-test fetches any URL with no restriction —
 * same bug as Lab 1 Easy. The metadata service itself requires no
 * authentication at all (this is how EVERY cloud's metadata service
 * worked before protections like AWS's IMDSv2 existed, and how a huge
 * number of instances were compromised via SSRF in the 2010s).
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');

const PORT = process.env.PORT || 12301;
const HOST = process.env.HOST || '0.0.0.0';
const METADATA_PORT = 19301;
const ROLE_NAME = 'CloudNotesInstanceRole';

// ─── Simulated cloud instance metadata service ──────────────────────────────
const metaApp = express();

metaApp.get('/latest/meta-data/iam/security-credentials/', (req, res) => {
  res.type('text/plain').send(ROLE_NAME);
});

metaApp.get(`/latest/meta-data/iam/security-credentials/${ROLE_NAME}`, (req, res) => {
  res.json({
    Code: 'Success',
    LastUpdated: new Date().toISOString(),
    Type: 'AWS-HMAC',
    AccessKeyId: 'ASIAFAKEACCESSKEYID01',
    SecretAccessKey: 'fake+secret+access+key+for+lab+use+only',
    Token: 'FLAG{cloud_metadata_ssrf_easy_ok}',
    Expiration: new Date(Date.now() + 3600_000).toISOString(),
  });
});

http.createServer(metaApp).listen(METADATA_PORT, '127.0.0.1', () => {
  console.log(`[CloudNotes] (simulated metadata service listening on 127.0.0.1:${METADATA_PORT})`);
});

// ─── CloudNotes main app ─────────────────────────────────────────────────────
const app = express();
app.use(express.urlencoded({ extended: true }));

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — CloudNotes</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#101820;color:#dce8ee}
    .wrap{max-width:720px;margin:40px auto;padding:0 16px}
    .card{background:#182530;border:1px solid #2c4356;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    input{padding:8px 10px;background:#101820;border:1px solid #2c4356;color:#dce8ee;border-radius:4px;width:70%;box-sizing:border-box}
    button{padding:8px 16px;background:#2176ae;border:1px solid #3a97d4;color:#fff;border-radius:4px;cursor:pointer}
    a{color:#6fb8e0}
    pre{background:#101820;border:1px solid #2c4356;padding:12px;border-radius:4px;overflow-x:auto;font-size:0.85em;white-space:pre-wrap;word-break:break-all}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('CloudNotes', `
    <div class="card">
      <h1>☁️ CloudNotes</h1>
      <p style="color:#8ba3bf">Paste a link in a note and we'll fetch a preview for you.</p>
      <form method="GET" action="/webhook-test">
        <input name="url" placeholder="https://example.com/article">
        <button>Preview</button>
      </form>
    </div>
  `));
});

// 🚨 VULNERABLE — no restriction on the target URL at all.
app.get('/webhook-test', async (req, res) => {
  const { url } = req.query || {};
  if (!url) return res.status(400).json({ error: 'url is required' });

  try {
    const r = await fetch(url);
    const body = await r.text();
    res.json({ status: r.status, body: body.slice(0, 3000) });
  } catch (e) {
    res.status(502).json({ error: 'fetch failed', detail: e.message });
  }
});

app.listen(PORT, HOST, () => {
  console.log(`\n[CloudNotes] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[CloudNotes] Visit http://localhost:' + PORT + ' to begin.\n');
});
