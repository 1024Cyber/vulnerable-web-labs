/**
 * web-labs :: 04-ssrf :: SSRF via HTML-to-PDF Rendering — Hard
 *
 * ReportGen's team closed the CSS gap properly this time — every
 * `url(...)` reference the renderer encounters, wherever it appears,
 * is now validated against the same internal-host blocklist used
 * elsewhere in this category. Both resource-loading mechanisms
 * (HTML tags, CSS url()) are genuinely covered now.
 *
 * But resource *loading* isn't the only way a renderer can be made to
 * fetch something — *navigation* is a separate mechanism entirely.
 * `<meta http-equiv="refresh" content="0;url=...">` tells the page to
 * navigate somewhere, and plenty of real HTML-to-PDF/screenshot tools
 * still honor it (some render the PAGE AT THE REDIRECT TARGET, which
 * is the whole point of supporting refresh in the first place — e.g.
 * for capturing pages that redirect to their final content). Nobody
 * building a "block resource-loading URLs" filter tends to think of
 * navigation as the same category of problem.
 *
 * 🚨 VULNERABLE: HTML tags and CSS url() are both properly validated
 * now, but `<meta refresh>` navigation is followed with no validation
 * at all.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');

const PORT = process.env.PORT || 12503;
const HOST = process.env.HOST || '0.0.0.0';
const INTERNAL_PORT = 19503;

// ─── Simulated internal-only service ────────────────────────────────────────
const internalApp = express();
internalApp.get('/finance/q3-report', (req, res) => {
  res.type('text/plain').send('FLAG{html_render_ssrf_meta_refresh_hard_ok}');
});
http.createServer(internalApp).listen(INTERNAL_PORT, '127.0.0.1', () => {
  console.log(`[ReportGen] (simulated internal finance service listening on 127.0.0.1:${INTERNAL_PORT})`);
});

// ✅ FIXED — strips the resource-loading tags...
function stripDangerousTags(html) {
  return html.replace(/<iframe[^>]*>.*?<\/iframe>/gis, '').replace(/<img[^>]*>/gi, '');
}

// ✅ FIXED — ...and now properly validates every CSS url() against the
// same internal-host blocklist, wherever it appears.
function isInternalHost(hostname) {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1') return true;
  const octets = h.split('.').map(Number);
  if (octets.length === 4 && octets.every((n) => !isNaN(n))) {
    const [a] = octets;
    if (a === 127 || a === 10 || a === 0) return true;
  }
  return false;
}

function validateUrl(url) {
  try {
    return !isInternalHost(new URL(url).hostname);
  } catch {
    return false;
  }
}

async function fetchResource(url, manifest) {
  try {
    const r = await fetch(url);
    const body = await r.text();
    manifest.push({ url, status: r.status, content: body.slice(0, 1000) });
  } catch (e) {
    manifest.push({ url, error: e.message });
  }
}

// 🚨 VULNERABLE — <meta refresh> triggers the renderer to navigate to
// a new URL entirely (not "load a resource" in the sense either of the
// earlier fixes considered), and that navigation target is never
// checked against validateUrl() at all.
async function renderToReport(html) {
  const cleaned = stripDangerousTags(html);
  const manifest = [];

  const cssUrlRegex = /url\(["']?([^"')]+)["']?\)/g;
  for (const m of cleaned.matchAll(cssUrlRegex)) {
    if (validateUrl(m[1])) await fetchResource(m[1], manifest);
    else manifest.push({ url: m[1], blocked: true });
  }

  const metaRefreshRegex = /<meta[^>]+http-equiv=["']refresh["'][^>]+content=["'][^;]+;\s*url=([^"']+)["']/i;
  const refreshMatch = cleaned.match(metaRefreshRegex);
  if (refreshMatch) {
    // 🚨 no validateUrl() check here at all
    await fetchResource(refreshMatch[1], manifest);
  }

  return manifest;
}

// ─── ReportGen main app ──────────────────────────────────────────────────────
const app = express();
app.use(express.text({ type: ['text/html', 'text/plain'], limit: '200kb' }));

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — ReportGen</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#161a24;color:#dde3ec}
    .wrap{max-width:720px;margin:40px auto;padding:0 16px}
    .card{background:#202533;border:1px solid #38425a;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    textarea{width:100%;height:160px;padding:10px;background:#161a24;border:1px solid #38425a;color:#dde3ec;border-radius:4px;box-sizing:border-box;font-family:monospace;font-size:0.85em}
    button{padding:8px 16px;background:#5865c9;border:1px solid #7b86e0;color:#fff;border-radius:4px;cursor:pointer;margin-top:8px}
    a{color:#9aa4f0}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('ReportGen', `
    <div class="card">
      <h1>📄 ReportGen</h1>
      <p style="color:#8ba3bf">Submit HTML and we'll render it to a PDF report for you.</p>
      <form method="POST" action="/generate-report">
        <textarea name="html" placeholder="&lt;h1&gt;My Report&lt;/h1&gt;"></textarea>
        <button>Generate</button>
      </form>
      <p style="color:#8ba3bf;font-size:0.85em">curl example in README.md</p>
    </div>
  `));
});

app.use(express.urlencoded({ extended: true }));

app.post('/generate-report', async (req, res) => {
  const html = typeof req.body === 'string' ? req.body : (req.body && req.body.html) || '';
  if (!html) return res.status(400).json({ error: 'html body is required' });

  const embedded_resources = await renderToReport(html);
  res.json({ status: 'rendered', embedded_resources });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ReportGen] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[ReportGen] Visit http://localhost:' + PORT + ' to begin.\n');
});
