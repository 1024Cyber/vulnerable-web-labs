/**
 * web-labs :: 04-ssrf :: SSRF via File Parsing (XXE) — Medium
 *
 * DocImporter's team fixed the easy-tier bug the way most real
 * guidance tells you to: reject any uploaded document containing a
 * `<!DOCTYPE` declaration outright, since that's where external
 * entities get defined. Reasonable fix — DOCTYPE really is gone now.
 *
 * But DOCTYPE/entities aren't the only part of the XML family that can
 * reach out to a URL. XInclude — a real, standardized XML mechanism
 * for composing documents out of other documents, commonly used for
 * exactly the kind of "shared template" feature this app added — can
 * fetch external content with no DOCTYPE involved at all. A fix that
 * targets "XXE" specifically, instead of "any XML feature that can
 * fetch a URL," leaves this completely open.
 *
 * 🚨 VULNERABLE: `<!DOCTYPE` is blocked, but `<xi:include href="...">`
 * is processed with no restriction whatsoever.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');

const PORT = process.env.PORT || 12402;
const HOST = process.env.HOST || '0.0.0.0';
const INTERNAL_PORT = 19402;

// ─── Simulated internal-only service ────────────────────────────────────────
const internalApp = express();
internalApp.get('/hr/employee-records', (req, res) => {
  res.type('text/plain').send('FLAG{xinclude_ssrf_doctype_filter_bypass_medium_ok}');
});
http.createServer(internalApp).listen(INTERNAL_PORT, '127.0.0.1', () => {
  console.log(`[DocImporter] (simulated internal HR service listening on 127.0.0.1:${INTERNAL_PORT})`);
});

// ✅ FIXED (DOCTYPE) — reject anything containing a DOCTYPE declaration.
function hasDoctype(xmlText) {
  return /<!DOCTYPE/i.test(xmlText);
}

// 🚨 VULNERABLE — a completely separate XML feature (XInclude), used
// for a "shared contact template" feature, fetches whatever URL is
// given with no restriction at all. Needs no DOCTYPE to work.
async function resolveXInclude(xmlText) {
  const xincludeRegex = /<xi:include\s+href="([^"]+)"\s*\/?>/g;
  let resolved = xmlText;
  const matches = [...xmlText.matchAll(xincludeRegex)];
  for (const match of matches) {
    const url = match[1];
    let value = '';
    try {
      const r = await fetch(url);
      value = await r.text();
    } catch (e) {
      value = `[xinclude fetch failed: ${e.message}]`;
    }
    resolved = resolved.replace(match[0], value);
  }
  return resolved;
}

function extractTag(xmlText, tag) {
  const m = xmlText.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return m ? m[1] : null;
}

// ─── DocImporter main app ───────────────────────────────────────────────────
const app = express();
app.use(express.text({ type: ['application/xml', 'text/xml', 'text/plain'], limit: '200kb' }));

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

  const resolved = await resolveXInclude(xmlText);
  const name = extractTag(resolved, 'name') || '(no <name> tag found)';

  res.json({ imported_contact_name: name });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DocImporter] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[DocImporter] Visit http://localhost:' + PORT + ' to begin.\n');
});
