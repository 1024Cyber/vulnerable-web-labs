/**
 * web-labs :: 04-ssrf :: SSRF via HTML-to-PDF Rendering — Medium
 *
 * ReportGen's team fixed the easy-tier bug by stripping `<iframe>` and
 * `<img>` tags from submitted HTML before rendering — the two obvious
 * "this loads a resource" tags. Reasonable first instinct.
 *
 * But HTML pages load resources through CSS too, and the renderer
 * still fully processes `<style>` blocks (it has to — otherwise
 * nothing would be styled correctly). A `background-image: url(...)`
 * declaration is resolved by the renderer exactly the same way an
 * `<img>` tag's `src` would be, and it was never on anyone's
 * "dangerous tags" list because it isn't a tag at all.
 *
 * 🚨 VULNERABLE: `<iframe>`/`<img>` are stripped, but CSS
 * `url(...)` references inside `<style>` blocks are fetched with no
 * restriction whatsoever.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');

const PORT = process.env.PORT || 12502;
const HOST = process.env.HOST || '0.0.0.0';
const INTERNAL_PORT = 19502;

// ─── Simulated internal-only service ────────────────────────────────────────
const internalApp = express();
internalApp.get('/finance/q3-report', (req, res) => {
  res.type('text/plain').send('FLAG{html_render_ssrf_css_url_medium_ok}');
});
http.createServer(internalApp).listen(INTERNAL_PORT, '127.0.0.1', () => {
  console.log(`[ReportGen] (simulated internal finance service listening on 127.0.0.1:${INTERNAL_PORT})`);
});

// ✅ FIXED — strips the two obvious resource-loading tags.
function stripDangerousTags(html) {
  return html.replace(/<iframe[^>]*>.*?<\/iframe>/gis, '').replace(/<img[^>]*>/gi, '');
}

// 🚨 VULNERABLE — the renderer still fully processes CSS, including
// background-image: url(...) inside <style> blocks. Not a tag, so the
// filter above never touches it.
async function renderToReport(html) {
  const cleaned = stripDangerousTags(html);
  const cssUrlRegex = /url\(["']?([^"')]+)["']?\)/g;
  const manifest = [];
  const matches = [...cleaned.matchAll(cssUrlRegex)];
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
  console.log(`\n[ReportGen] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[ReportGen] Visit http://localhost:' + PORT + ' to begin.\n');
});
