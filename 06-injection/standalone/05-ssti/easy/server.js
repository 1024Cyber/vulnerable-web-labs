/**
 * web-labs :: 06-injection :: Server-Side Template Injection (SSTI) — Easy
 *
 * ReportBuilder renders a user-supplied report template server-side.
 * `{{expr}}` blocks are evaluated via `new Function()` with zero
 * sandboxing. Unlike `require` (which is module-local and NOT visible
 * inside a `new Function()`), Node's `process` global IS visible as a
 * bare identifier — and from there, `process.binding('spawn_sync')`
 * gives direct, synchronous process execution.
 *
 * 🚨 VULNERABLE: full server-side remote code execution, no filter at all.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 14401;
const HOST = process.env.HOST || '0.0.0.0';

const FLAG = 'FLAG{ssti_easy_ok}';
fs.writeFileSync(path.join(__dirname, 'secret.txt'), FLAG + '\n');

function renderTemplate(template) {
  return String(template).replace(/\{\{(.*?)\}\}/g, (_, expr) => {
    try {
      const fn = new Function('return (' + expr + ')');
      return String(fn());
    } catch (e) {
      return '[error: ' + e.message + ']';
    }
  });
}

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>📄 ReportBuilder — SSTI (Easy)</h1>
    <p>POST /api/render {"template":"..."} — supports {{expr}} blocks.</p>
  </body></html>`);
});

// 🚨 VULNERABLE — no filtering at all.
app.post('/api/render', (req, res) => {
  const template = String((req.body && req.body.template) || '');
  res.json({ output: renderTemplate(template) });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ReportBuilder] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[ReportBuilder] Visit http://localhost:' + PORT + ' to begin.\n');
});
