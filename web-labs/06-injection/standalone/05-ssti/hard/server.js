/**
 * web-labs :: 06-injection :: Server-Side Template Injection (SSTI) — Hard
 *
 * The filter now flattens quotes, backticks, and whitespace before
 * checking for "process" — closing the medium tier's concatenation
 * trick completely. But flattening still only catches the word if it
 * appears somewhere, in some form, in the submitted text. A string
 * built entirely at RUNTIME from character codes never contains the
 * word "process" anywhere in what you actually send.
 *
 * 🚨 VULNERABLE: no static substring check can catch a string that is
 * only ever assembled after the filter has already run.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 14403;
const HOST = process.env.HOST || '0.0.0.0';

const FLAG = 'FLAG{ssti_hard_ok}';
fs.writeFileSync(path.join(__dirname, 'secret.txt'), FLAG + '\n');

function renderTemplate(template) {
  return String(template).replace(/\{\{(.*?)\}\}/g, (_, expr) => {
    // ✅ "FIXED" (concatenation) — flattens quotes/backticks/whitespace
    // before checking, closing medium's `'pro'+'cess'` trick.
    const flattened = expr.replace(/['"`\s+]/g, '').toLowerCase();
    if (flattened.includes('process')) {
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
    <h1>📄 ReportBuilder — SSTI (Hard)</h1>
    <p>POST /api/render {"template":"..."}</p>
  </body></html>`);
});

app.post('/api/render', (req, res) => {
  const template = String((req.body && req.body.template) || '');
  res.json({ output: renderTemplate(template) });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ReportBuilder] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[ReportBuilder] Visit http://localhost:' + PORT + ' to begin.\n');
});
