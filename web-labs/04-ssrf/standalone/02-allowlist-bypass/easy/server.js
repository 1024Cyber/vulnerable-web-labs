/**
 * web-labs :: 04-ssrf :: Allowlist Bypass — Easy
 *
 * PartnerSync — syncs data with exactly one trusted integration
 * partner. Unlike Lab 1's blocklist (block known-bad), this app uses
 * an ALLOWLIST (permit only one known-good host) — generally the
 * stronger pattern, since it fails closed instead of open. But an
 * allowlist is only as strong as how carefully it checks the URL.
 *
 * 🚨 VULNERABLE: the allowlist checks whether the trusted hostname
 * string appears ANYWHERE in the submitted URL — not whether it's
 * actually the host.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 12101;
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

// 🚨 VULNERABLE — checks whether the trusted string appears anywhere
// in the raw URL text, not whether it's the actual host.
function isAllowed(rawUrl) {
  return rawUrl.includes(TRUSTED_HOST);
}

app.post('/sync-data', async (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });

  if (!isAllowed(url)) {
    return res.status(403).json({ error: `blocked: only ${TRUSTED_HOST} is allowed` });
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
    <p>This panel is not meant to be internet-accessible.</p>
    <p>FLAG{allowlist_bypass_easy_ok}</p>
  `);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[PartnerSync] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[PartnerSync] Visit http://localhost:' + PORT + ' to begin.\n');
});
