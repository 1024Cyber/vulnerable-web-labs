/**
 * web-labs :: 04-ssrf :: Basic SSRF — Easy
 *
 * WebhookPing — a tool for testing your webhook endpoint before going
 * live with an integration. You give it a URL, it fetches it
 * server-side and shows you the response. Extremely common real SSRF
 * source — webhook/URL-preview/"fetch avatar from URL" features are
 * among the most frequently reported SSRF vectors in bug bounty
 * programs, precisely because the feature's entire JOB is "make an
 * HTTP request to a URL the user gives you."
 *
 * This app also hosts an internal admin panel — the kind of thing
 * that's "not meant to be internet-accessible" because it isn't linked
 * from anywhere and isn't supposed to be reachable from outside the
 * server's own network. SSRF defeats that assumption entirely: if the
 * SERVER can reach it, and the server will fetch any URL you ask it to,
 * then so can you — indirectly, through the vulnerable feature.
 *
 * 🚨 VULNERABLE: /webhook-test performs an unrestricted server-side
 * fetch of whatever URL is submitted. No validation on scheme, host, or
 * IP at all.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 12001;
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

// 🚨 VULNERABLE — fetches whatever URL is given, no validation at all.
app.post('/webhook-test', async (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });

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
    <p>FLAG{basic_ssrf_easy_ok}</p>
  `);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[WebhookPing] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[WebhookPing] Visit http://localhost:' + PORT + ' to begin.\n');
});
