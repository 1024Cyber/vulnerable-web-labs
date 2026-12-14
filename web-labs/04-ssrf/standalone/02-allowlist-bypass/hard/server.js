/**
 * web-labs :: 04-ssrf :: Allowlist Bypass — Hard
 *
 * PartnerSync's team did it properly this time: `new URL(url).hostname`,
 * exact string comparison against the one trusted host. No parsing
 * tricks left — this check is genuinely solid.
 *
 * The gap isn't in the validation at all anymore. It's that the
 * validator only ever looks at the URL you submitted — and the actual
 * HTTP client follows redirects automatically, without asking the
 * validator's opinion on where a 3xx response's Location header
 * points. The trusted partner's real API happens to expose its own
 * legitimate "forward to a URL" feature (lots of real partner/webhook
 * APIs have something like this — click-tracking, callback relaying,
 * webhook retries). If the partner's own feature can be pointed
 * anywhere, then so, indirectly, can you.
 *
 * Setup note: this tier needs `partner-api.example.com` to resolve to
 * 127.0.0.1 so the "trusted partner" can actually be reached locally.
 * Add this line to /etc/hosts (one-time):
 *   127.0.0.1 partner-api.example.com
 *
 * 🚨 VULNERABLE: the host allowlist is checked once, against the
 * submitted URL only — `fetch()`'s default redirect-following behavior
 * means a 3xx response from that (genuinely trusted, correctly
 * validated) host can send the real request anywhere.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 12103;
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

// ✅ FIXED — genuine URL parsing, exact hostname comparison. Both of
// the earlier tiers' tricks are dead against this check.
function isAllowed(rawUrl) {
  try {
    return new URL(rawUrl).hostname === TRUSTED_HOST;
  } catch {
    return false;
  }
}

app.post('/sync-data', async (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });

  if (!isAllowed(url)) {
    return res.status(403).json({ error: `blocked: only ${TRUSTED_HOST} is allowed` });
  }

  // 🚨 validated once, against the URL above — but fetch() follows
  // redirects by default, and whatever the redirect points to is never
  // checked against the allowlist at all.
  try {
    const r = await fetch(url);
    const body = await r.text();
    res.json({ status: r.status, redirected: r.redirected, final_url: r.url, body: body.slice(0, 3000) });
  } catch (e) {
    res.status(502).json({ error: 'fetch failed', detail: e.message });
  }
});

// The trusted partner's own API — including a real, legitimate feature
// it exposes for relaying/forwarding requests onward, the kind of thing
// plenty of real webhook/partner APIs offer.
app.get('/legit-partner-redirect-demo', (req, res) => {
  const { dest } = req.query;
  if (!dest) return res.status(400).send('missing dest');
  res.redirect(302, dest);
});

// Not linked anywhere. Not meant to be reachable from outside.
app.get('/internal/admin-panel', (req, res) => {
  res.send(`
    <h1>🔒 Internal Admin Panel</h1>
    <p>This panel is not meant to be internet-accessible.</p>
    <p>FLAG{allowlist_redirect_bypass_hard_ok}</p>
  `);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[PartnerSync] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[PartnerSync] Visit http://localhost:' + PORT + ' to begin.\n');
});
