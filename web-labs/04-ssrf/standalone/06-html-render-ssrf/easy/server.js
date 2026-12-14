/**
 * web-labs :: 04-ssrf :: SSRF via HTML-to-PDF Rendering — Easy
 *
 * ReportGen — turns user-submitted HTML into a PDF report. This is yet
 * another distinct SSRF *source*: the fetch isn't a direct fetch() call
 * at all, and it isn't an XML-parser quirk either — it's a side effect
 * of a rendering engine loading whatever resources the HTML references
 * in order to draw the page. Real HTML-to-PDF tools (wkhtmltopdf,
 * Puppeteer/headless-Chrome-based renderers, Electron-based exporters)
 * all do this, and "generate a PDF/screenshot from user HTML" is an
 * extremely common real feature — invoices, reports, shareable
 * previews, email templates.
 *
 * (This lab simulates the renderer's resource-loading step with a
 * small stand-in rather than running a real headless browser, since
 * that's not practical to bundle in a portable local lab — the
 * underlying bug, a rendering engine fetching attacker-referenced
 * resources during HTML-to-PDF/screenshot generation, is extremely
 * real and has affected multiple real products.)
 *
 * 🚨 VULNERABLE: any `<iframe src="...">` or `<img src="...">` in the
 * submitted HTML is fetched by the "renderer" with no restriction, and
 * logged in the generated report's resource manifest.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');

const PORT = process.env.PORT || 12501;
const HOST = process.env.HOST || '0.0.0.0';
const INTERNAL_PORT = 19501;

// ─── Simulated internal-only service ────────────────────────────────────────
const internalApp = express();
internalApp.get('/finance/q3-report', (req, res) => {
  res.type('text/plain').send('FLAG{html_render_ssrf_iframe_easy_ok}');
});
http.createServer(internalApp).listen(INTERNAL_PORT, '127.0.0.1', () => {
  console.log(`[ReportGen] (simulated internal finance service listening on 127.0.0.1:${INTERNAL_PORT})`);
});

// ─── Simulated HTML-to-PDF renderer ─────────────────────────────────────────
// Stand-in for what a real rendering engine does: find every resource
// reference in the submitted HTML and load it, just like a browser
// would while drawing the page for PDF/screenshot output.
async function renderToReport(html) {
  const resourceRegex = /<(?:iframe|img)[^>]+src="([^"]+)"/g;
  const manifest = [];
  const matches = [...html.matchAll(resourceRegex)];
  for (const m of matches) {
    const url = m[1];
    try {
      const r = await fetch(url);
      const body = await r.text();
      manifest.push({ url, status: r.status, content: body.slice(0, 1000) });
    } catch (e) {
      manifest.push({ url, error: e.message });
    }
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
  console.log(`\n[ReportGen] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[ReportGen] Visit http://localhost:' + PORT + ' to begin.\n');
});
