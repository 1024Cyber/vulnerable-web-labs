/**
 * web-labs :: 04-ssrf :: CloudVault (Boss App)
 *
 * CloudVault is a cloud document storage service. You're testing its
 * "import a document from a URL" feature. Three SSRF techniques from
 * this category chain together into full, persistent backdoor access:
 *
 *   Stage 1 (blocklist bypass) → Stage 2 (cloud metadata theft)
 *     → Stage 3 (stolen credentials unlock a persistent backdoor)
 *
 * Build conventions: 🚨 marks each vulnerable spot. DO NOT deploy this
 * anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');
const crypto = require('crypto');

const PORT = process.env.PORT || 12000;
const HOST = process.env.HOST || '0.0.0.0';

const DISCOVERY_PORT = 19701;
const METADATA_PORT = 19702;
const ADMIN_API_PORT = 19703;
const ROLE_NAME = 'CloudVaultInstanceRole';

const issuedCredentials = {
  AccessKeyId: 'ASIAFAKECLOUDVAULT001',
  SecretAccessKey: crypto.randomBytes(20).toString('hex'),
};

let backdoorRegistered = false;

// ─── Stage 1 target: internal service discovery ────────────────────────────
const discoveryApp = express();
discoveryApp.get('/internal/service-registry', (req, res) => {
  res.json({
    note: 'internal network — not internet-routable',
    services: [
      { name: 'instance-metadata', port: METADATA_PORT },
      { name: 'admin-api', port: ADMIN_API_PORT },
    ],
  });
});
http.createServer(discoveryApp).listen(DISCOVERY_PORT, '127.0.0.1', () => {
  console.log(`[CloudVault] (internal service registry listening on 127.0.0.1:${DISCOVERY_PORT})`);
});

// ─── Stage 2 target: cloud instance metadata service (IMDSv1-style) ────────
const metaApp = express();
metaApp.get('/latest/meta-data/iam/security-credentials/', (req, res) => {
  res.type('text/plain').send(ROLE_NAME);
});
metaApp.get(`/latest/meta-data/iam/security-credentials/${ROLE_NAME}`, (req, res) => {
  res.json({
    Code: 'Success',
    LastUpdated: new Date().toISOString(),
    Type: 'AWS-HMAC',
    AccessKeyId: issuedCredentials.AccessKeyId,
    SecretAccessKey: issuedCredentials.SecretAccessKey,
    Expiration: new Date(Date.now() + 3600_000).toISOString(),
  });
});
http.createServer(metaApp).listen(METADATA_PORT, '127.0.0.1', () => {
  console.log(`[CloudVault] (simulated metadata service listening on 127.0.0.1:${METADATA_PORT})`);
});

// ─── Stage 3 target: internal admin API ────────────────────────────────────
const adminApp = express();
adminApp.use(express.json());
adminApp.use(express.urlencoded({ extended: true }));

// Accepts GET with query params as well as POST with a JSON body —
// curl-friendly by design, and the only form reachable through the
// simple GET-only /import-document SSRF vector used to get here.
function handleBackdoorRegistration(req, res) {
  const src = req.method === 'GET' ? req.query : req.body || {};
  const { url, accessKeyId, secretAccessKey } = src;
  if (
    accessKeyId !== issuedCredentials.AccessKeyId ||
    secretAccessKey !== issuedCredentials.SecretAccessKey
  ) {
    return res.status(403).json({ error: 'invalid credentials' });
  }
  if (!url) return res.status(400).json({ error: 'url is required' });

  backdoorRegistered = true;
  res.json({
    status: 'registered',
    message: 'Backdoor webhook registered — will be called on every future admin login, indefinitely.',
    flag: 'CV{blocklist_bypass_metadata_theft_backdoor_webhook_full_chain}',
  });
}
adminApp.get('/admin/register-backdoor-webhook', handleBackdoorRegistration);
adminApp.post('/admin/register-backdoor-webhook', handleBackdoorRegistration);
http.createServer(adminApp).listen(ADMIN_API_PORT, '127.0.0.1', () => {
  console.log(`[CloudVault] (internal admin API listening on 127.0.0.1:${ADMIN_API_PORT})`);
});

// ─── CloudVault main app ─────────────────────────────────────────────────────
const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — CloudVault</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#0b1320;color:#dce6f0}
    .wrap{max-width:760px;margin:40px auto;padding:0 16px}
    .card{background:#131f33;border:1px solid #27405c;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.5em;margin:0 0 16px}
    input{padding:8px 10px;background:#0b1320;border:1px solid #27405c;color:#dce6f0;border-radius:4px;width:70%;box-sizing:border-box}
    button{padding:8px 16px;background:#2a6ed6;border:1px solid #4a8cf0;color:#fff;border-radius:4px;cursor:pointer}
    a{color:#6fa8f0}
    pre{background:#0b1320;border:1px solid #27405c;padding:12px;border-radius:4px;overflow-x:auto;font-size:0.85em;white-space:pre-wrap;word-break:break-all}
    .tag{display:inline-block;padding:2px 8px;border-radius:12px;font-size:0.75em;font-weight:600;background:#152a42;color:#6fa8f0}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('CloudVault', `
    <div class="card" style="text-align:center;padding:48px 24px">
      <h1 style="font-size:2em;margin-bottom:8px">☁️ CloudVault</h1>
      <p style="color:#8ba3bf">Import a document from a URL — we'll fetch and store it for you.</p>
    </div>
    <div class="card">
      <h1>🔍 Hacker Note</h1>
      <p style="color:#8ba3bf;font-size:0.9em;margin:0">
        This boss app chains <strong style="color:#dce6f0">3 SSRF techniques</strong> from this
        category into full, persistent backdoor access. Each stage unlocks the next target —
        work through them in order. See README.md for the full walkthrough.
      </p>
    </div>
  `));
});

// 🚨 VULNERABLE — naive substring blocklist on the raw URL text, same
// gap as Lab 1 Medium: checks for the literal strings, never actually
// parses the URL. Decimal/octal/hex IP forms sail straight through.
function looksBlocked(rawUrl) {
  const u = rawUrl.toLowerCase();
  return u.includes('localhost') || u.includes('127.0.0.1') || u.includes('0.0.0.0');
}

app.post('/import-document', async (req, res) => {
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

app.get('/api/chain-status', (req, res) => {
  res.json({
    backdoor_registered: backdoorRegistered,
    stage1_hint: `POST /import-document with a decimal-IP-encoded URL pointing at /internal/service-registry on port ${DISCOVERY_PORT}`,
    stage2_hint: `Use the discovered metadata port to list the IAM role, then steal its credentials`,
    stage3_hint: `Use the discovered admin-api port, POST /admin/register-backdoor-webhook with the stolen accessKeyId + secretAccessKey`,
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[CloudVault] Boss app running at http://${HOST}:${PORT}`);
  console.log('[CloudVault] Visit http://localhost:' + PORT + ' to begin.\n');
});
