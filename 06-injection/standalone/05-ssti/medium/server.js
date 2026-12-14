/**
 * web-labs :: 06-injection :: Server-Side Template Injection (SSTI) — Medium
 *
 * ReportBuilder now blocks the literal word "process" before
 * evaluating a template. JavaScript property access doesn't require
 * writing the property name as a literal identifier — a dynamically
 * built string works identically with bracket notation.
 *
 * 🚨 VULNERABLE: the filter checks for the contiguous substring
 * "process"; `this['pro'+'cess']` never contains it.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 14402;
const HOST = process.env.HOST || '0.0.0.0';

const FLAG = 'FLAG{ssti_medium_ok}';
fs.writeFileSync(path.join(__dirname, 'secret.txt'), FLAG + '\n');

function renderTemplate(template) {
  return String(template).replace(/\{\{(.*?)\}\}/g, (_, expr) => {
    // 🚨 VULNERABLE — case-insensitive but purely literal; a
    // dynamically-assembled string (concatenation, brackets, etc.)
    // never matches the substring check at all.
    if (/process/i.test(expr)) {
      return '[blocked: forbidden identifier]';
    }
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
    <h1>📄 ReportBuilder — SSTI (Medium)</h1>
    <p>POST /api/render {"template":"..."} — "process" is blocked now.</p>
  </body></html>`);
});

app.post('/api/render', (req, res) => {
  const template = String((req.body && req.body.template) || '');
  res.json({ output: renderTemplate(template) });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ReportBuilder] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[ReportBuilder] Visit http://localhost:' + PORT + ' to begin.\n');
});
