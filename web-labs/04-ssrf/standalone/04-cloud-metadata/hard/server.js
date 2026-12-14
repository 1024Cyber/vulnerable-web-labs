/**
 * web-labs :: 04-ssrf :: Cloud Metadata SSRF — Hard
 *
 * CloudNotes' team closed the medium-tier gap: the link previewer is
 * back to a simple GET-only, URL-only fetch — no method or header
 * control at all, so the IMDSv2 PUT-token dance can't be performed
 * through it anymore.
 *
 * But the app itself legitimately needs a metadata token for its own
 * background work (checking instance health, tagging logs with
 * instance info — real, ordinary operational needs), so it acquires
 * one at startup and keeps it cached in memory. A debug route that
 * exposes that cached token for troubleshooting — added during
 * development, never removed before shipping — is still sitting there,
 * reachable directly, no SSRF needed to find it at all.
 *
 * The metadata service also accepts its token via a query parameter as
 * well as the header, for curl-friendliness — a small, realistic API
 * design choice that turns out to matter a lot once the token itself
 * has leaked somewhere else.
 *
 * 🚨 VULNERABLE: two independent, individually-minor issues — a
 * forgotten debug endpoint, and a token-via-query-param convenience —
 * combine into a full bypass of an otherwise-solid control.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');
const crypto = require('crypto');

const PORT = process.env.PORT || 12303;
const HOST = process.env.HOST || '0.0.0.0';
const METADATA_PORT = 19303;
const ROLE_NAME = 'CloudNotesInstanceRole';

// ─── Simulated cloud instance metadata service (IMDSv2-style) ──────────────
const validTokens = new Set();

function issueToken() {
  const token = crypto.randomBytes(16).toString('hex');
  validTokens.add(token);
  setTimeout(() => validTokens.delete(token), 120_000);
  return token;
}

const metaApp = express();

metaApp.put('/latest/api/token', (req, res) => {
  res.type('text/plain').send(issueToken());
});

// 🚨 Accepts the token via header OR query param — a small
// curl-friendliness concession with real consequences once a token
// leaks somewhere that isn't header-shaped.
function requireToken(req, res, next) {
  const token = req.headers['x-metadata-token'] || req.query.token;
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
    AccessKeyId: 'ASIAFAKEACCESSKEYID03',
    SecretAccessKey: 'fake+secret+access+key+for+lab+use+only',
    Token: 'FLAG{cloud_metadata_leaked_token_hard_ok}',
    Expiration: new Date(Date.now() + 3600_000).toISOString(),
  });
});

const metaServer = http.createServer(metaApp);
metaServer.listen(METADATA_PORT, '127.0.0.1', () => {
  console.log(`[CloudNotes] (simulated IMDSv2-style metadata service listening on 127.0.0.1:${METADATA_PORT})`);
});

// ─── CloudNotes main app ─────────────────────────────────────────────────────
const app = express();
app.use(express.urlencoded({ extended: true }));

// The app's own legitimate background need for a token — acquired at
// startup and refreshed periodically, same as any real instance
// tagging/health-check background job would do.
let cachedOpsToken = null;
function refreshOpsToken() {
  cachedOpsToken = crypto.randomBytes(16).toString('hex');
  validTokens.add(cachedOpsToken);
  setTimeout(() => validTokens.delete(cachedOpsToken), 120_000);
}
refreshOpsToken();
setInterval(refreshOpsToken, 90_000);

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

// ✅ FIXED (method/headers) — GET-only, URL-only. The medium-tier
// trick (PUT for a token, custom header to use it) has no way in here.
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

// 🚨 Forgotten debug route — added during development, never removed.
// No SSRF needed to reach this; it's directly public.
app.get('/debug/last-metadata-token', (req, res) => {
  res.json({ note: 'internal troubleshooting only — remove before ship', token: cachedOpsToken });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[CloudNotes] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[CloudNotes] Visit http://localhost:' + PORT + ' to begin.\n');
});
