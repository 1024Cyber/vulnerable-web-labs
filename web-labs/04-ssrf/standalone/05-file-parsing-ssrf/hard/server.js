/**
 * web-labs :: 04-ssrf :: SSRF via File Parsing (XXE) — Hard
 *
 * DocImporter's XML contact importer is properly hardened now: both
 * `<!DOCTYPE` and `<xi:include>` are rejected outright. That endpoint
 * is genuinely safe.
 *
 * But it added an avatar feature that accepts SVG uploads and
 * generates a server-side thumbnail — and SVG, being XML-based itself,
 * has its own completely ordinary way to reference external content
 * that has nothing to do with DOCTYPEs or XInclude at all: an
 * `<image href="...">` element. Real SVG rasterizers (librsvg,
 * resvg, ImageMagick's SVG delegate, headless-browser-based renderers)
 * resolve that reference to actually render the embedded image — and
 * plenty of them will fetch an arbitrary URL to do it, with no
 * awareness that the SVG came from an untrusted upload.
 *
 * (This lab simulates the rasterizer's fetch-and-embed behavior with a
 * small stand-in, since installing a real native rasterizer isn't
 * practical for a portable lab — the underlying bug, SSRF via SVG
 * `<image>` references during server-side rendering, is genuinely
 * real and has been found in multiple real products.)
 *
 * 🚨 VULNERABLE: the avatar rasterizer fetches whatever URL an
 * `<image href="...">` points to, with no restriction — and its error
 * message, meant for debugging bad uploads, echoes back a preview of
 * whatever it fetched if that content doesn't look like a real image.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');

const PORT = process.env.PORT || 12403;
const HOST = process.env.HOST || '0.0.0.0';
const INTERNAL_PORT = 19403;

// ─── Simulated internal-only service ────────────────────────────────────────
// Note: this returns text/plain, not an image — representing whatever
// real internal service the attacker points the rasterizer at. It
// doesn't need to pretend to be an image for this bug; quite the
// opposite, see rasterizeSvg() below.
const internalApp = express();
internalApp.get('/hr/employee-records', (req, res) => {
  res.type('text/plain').send('FLAG{svg_rasterizer_ssrf_error_leak_hard_ok}');
});
http.createServer(internalApp).listen(INTERNAL_PORT, '127.0.0.1', () => {
  console.log(`[DocImporter] (simulated internal HR service listening on 127.0.0.1:${INTERNAL_PORT})`);
});

// ✅ FIXED (both DOCTYPE and XInclude) — the contact importer below is
// now genuinely hardened against both earlier tiers' tricks.
function hasDoctype(xmlText) {
  return /<!DOCTYPE/i.test(xmlText);
}
function hasXInclude(xmlText) {
  return /<xi:include/i.test(xmlText);
}

// 🚨 VULNERABLE — simulates a real SVG rasterizer resolving an
// <image href="..."> reference to render it, with no restriction on
// the target at all. Its error path (meant to help debug "why didn't
// my avatar render") echoes back a preview of whatever it fetched.
async function rasterizeSvg(svgText) {
  const imgRegex = /<image[^>]+(?:href|xlink:href)="([^"]+)"/;
  const m = svgText.match(imgRegex);
  if (!m) return { ok: true, message: 'Avatar processed successfully (no embedded image reference).' };

  const url = m[1];
  try {
    const r = await fetch(url);
    const contentType = r.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      const body = await r.text();
      return {
        ok: false,
        error: `rasterization failed: embedded resource is not a valid image (content-type: ${contentType})`,
        debug_preview: body.slice(0, 500),
      };
    }
    return { ok: true, message: 'Avatar processed successfully.' };
  } catch (e) {
    return { ok: false, error: `rasterization failed: ${e.message}` };
  }
}

function extractTag(xmlText, tag) {
  const m = xmlText.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return m ? m[1] : null;
}

// ─── DocImporter main app ───────────────────────────────────────────────────
const app = express();
app.use(express.text({ type: ['application/xml', 'text/xml', 'text/plain', 'image/svg+xml'], limit: '200kb' }));

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — DocImporter</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#1c1710;color:#f0e6d2}
    .wrap{max-width:720px;margin:40px auto;padding:0 16px}
    .card{background:#2a2217;border:1px solid #4a3c28;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    textarea{width:100%;height:160px;padding:10px;background:#1c1710;border:1px solid #4a3c28;color:#f0e6d2;border-radius:4px;box-sizing:border-box;font-family:monospace;font-size:0.85em}
    button{padding:8px 16px;background:#b8792f;border:1px solid #d4954a;color:#fff;border-radius:4px;cursor:pointer;margin-top:8px}
    a{color:#e0b068}
    pre{background:#1c1710;border:1px solid #4a3c28;padding:12px;border-radius:4px;overflow-x:auto;font-size:0.85em;white-space:pre-wrap;word-break:break-all}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('DocImporter', `
    <div class="card">
      <h1>📇 DocImporter</h1>
      <p style="color:#c0a878">Upload an XML file to bulk-import a contact.</p>
      <form method="POST" action="/import-contacts">
        <textarea name="xml" placeholder="&lt;contact&gt;&lt;name&gt;Jane Doe&lt;/name&gt;&lt;/contact&gt;"></textarea>
        <button>Import</button>
      </form>
      <p style="color:#c0a878;font-size:0.85em">curl example in README.md</p>
    </div>
  `));
});

// Browser form posts urlencoded; curl can post raw XML directly with
// Content-Type: application/xml. Handle both.
app.use(express.urlencoded({ extended: true }));

app.post('/import-contacts', async (req, res) => {
  const xmlText = typeof req.body === 'string' ? req.body : (req.body && req.body.xml) || '';
  if (!xmlText) return res.status(400).json({ error: 'xml body is required' });

  if (hasDoctype(xmlText)) {
    return res.status(400).json({ error: 'DOCTYPE declarations are not allowed' });
  }
  if (hasXInclude(xmlText)) {
    return res.status(400).json({ error: 'XInclude is not allowed' });
  }

  const name = extractTag(xmlText, 'name') || '(no <name> tag found)';
  res.json({ imported_contact_name: name });
});

app.post('/upload-avatar', async (req, res) => {
  const svgText = typeof req.body === 'string' ? req.body : (req.body && req.body.svg) || '';
  if (!svgText) return res.status(400).json({ error: 'svg body is required' });

  const result = await rasterizeSvg(svgText);
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DocImporter] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[DocImporter] Visit http://localhost:' + PORT + ' to begin.\n');
});
