/**
 * web-labs :: 04-ssrf :: SSRF via File Parsing (XXE) — Easy
 *
 * DocImporter — lets you upload an XML file to bulk-import contacts.
 * This is a different SSRF *source* from every other lab in this
 * category: the attacker-controlled input isn't a URL field at all —
 * it's a file, and the vulnerability lives in how the server parses
 * XML's own DOCTYPE/entity machinery. This is the single most common
 * real-world SSRF-adjacent bug class in enterprise software, because
 * XML-based file formats are everywhere (SOAP APIs, SVG, DOCX/XLSX,
 * RSS/Atom feeds, config files) and most *server-side* XML libraries in
 * mainstream enterprise languages (Java, PHP, Python's lxml, .NET)
 * historically resolved external entities by default, unless a
 * developer explicitly hardened the parser.
 *
 * (Node's own mainstream XML libraries deliberately don't support this
 * at all out of the box — a genuine ecosystem-level mitigation. This
 * lab simulates the classic vulnerable-parser behavior with a small,
 * clearly-labeled stand-in, so the underlying bug class — which is
 * extremely real and current in Java/PHP/Python/.NET backends — is
 * still faithfully practiceable here.)
 *
 * 🚨 VULNERABLE: external entities declared in a DOCTYPE are resolved
 * via a real server-side fetch, and their content is substituted
 * directly into the parsed output.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');

const PORT = process.env.PORT || 12401;
const HOST = process.env.HOST || '0.0.0.0';
const INTERNAL_PORT = 19401;

// ─── Simulated internal-only service ────────────────────────────────────────
const internalApp = express();
internalApp.get('/hr/employee-records', (req, res) => {
  res.type('text/plain').send('FLAG{xxe_ssrf_direct_reflection_easy_ok}');
});
http.createServer(internalApp).listen(INTERNAL_PORT, '127.0.0.1', () => {
  console.log(`[DocImporter] (simulated internal HR service listening on 127.0.0.1:${INTERNAL_PORT})`);
});

// ─── Simulated vulnerable XML entity resolver ───────────────────────────────
// Deliberately simplified stand-in for what a non-hardened XML parser
// (libxml2, Java's default DocumentBuilderFactory, etc.) actually does:
// read <!ENTITY name SYSTEM "url"> declarations, fetch that url for
// real, and substitute &name; with the fetched content wherever it
// appears in the document.
async function resolveExternalEntities(xmlText) {
  const entityRegex = /<!ENTITY\s+(\w+)\s+SYSTEM\s+"([^"]+)"\s*>/g;
  const entities = {};
  let m;
  while ((m = entityRegex.exec(xmlText))) {
    entities[m[1]] = m[2];
  }

  let resolved = xmlText;
  for (const [name, url] of Object.entries(entities)) {
    let value = '';
    try {
      const r = await fetch(url);
      value = await r.text();
    } catch (e) {
      value = `[external entity fetch failed: ${e.message}]`;
    }
    resolved = resolved.split(`&${name};`).join(value);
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

  const resolved = await resolveExternalEntities(xmlText);
  const name = extractTag(resolved, 'name') || '(no <name> tag found)';

  res.json({ imported_contact_name: name });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DocImporter] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[DocImporter] Visit http://localhost:' + PORT + ' to begin.\n');
});
