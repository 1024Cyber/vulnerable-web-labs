/**
 * web-labs :: 03-xss :: Client-Side Template Injection — Easy
 *
 * GreetMe — write a greeting card message, and MiniTemplate (a tiny
 * client-side templating engine, `{{expression}}` syntax, modeled on
 * the real history of AngularJS 1.x client-side template injection —
 * one of the most well-documented CSTI vulnerability classes that
 * exists) will render it for you, evaluating any `{{...}}` blocks as
 * live JavaScript expressions against a scope object.
 *
 * This is a fundamentally different bug from every other XSS lab in
 * this project: there's no HTML injection or sanitizer gap involved at
 * all. The TEMPLATE LANGUAGE ITSELF is designed to evaluate arbitrary
 * expressions — the "vulnerability" is that expression evaluation
 * isn't actually sandboxed from the rest of the JavaScript runtime,
 * despite looking like it should be.
 *
 * (MiniTemplate here is a small stand-in for real template engines
 * like early AngularJS — the real engine is more sophisticated, but
 * the underlying bug class, and every bypass technique in this lab,
 * is faithful to real, historical, disclosed AngularJS sandbox-escape
 * CVEs.)
 *
 * Testability note: same jsdom "admin bot" pattern as the other XSS
 * labs — see Lab 1 Easy's README for why.
 *
 * 🚨 VULNERABLE: `{{...}}` expressions are evaluated via `new
 * Function()` with zero restriction on what they can reference.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { JSDOM } = require('jsdom');
const tough = require('tough-cookie');
const crypto = require('crypto');

const PORT = process.env.PORT || 11601;
const HOST = process.env.HOST || '0.0.0.0';

const ADMIN_SECRET = 'admin-' + crypto.randomBytes(8).toString('hex');
let solved = false;
let lastExfil = null;
let message = 'Happy Birthday, {{name}}!';

const app = express();
app.use(express.urlencoded({ extended: true }));

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — GreetMe</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#1a1c14;color:#eef0dc}
    .wrap{max-width:680px;margin:40px auto;padding:0 16px}
    .card{background:#232619;border:1px solid #3f4530;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    input{padding:8px 10px;background:#1a1c14;border:1px solid #3f4530;color:#eef0dc;border-radius:4px;width:85%;box-sizing:border-box;font-family:monospace;font-size:0.85em}
    button{padding:8px 16px;background:#8ba83d;border:1px solid #a9cc52;color:#fff;border-radius:4px;cursor:pointer;margin-top:8px}
    a{color:#c3dc7f}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('GreetMe', `
    <div class="card">
      <h1>🎉 GreetMe</h1>
      <p style="color:#b8c99a">Write a greeting card message — use {{name}} for a personal touch.</p>
      <form method="POST" action="/render">
        <input name="message" value="${message}">
        <button>Save</button>
      </form>
      <p><a href="/card">View the card →</a></p>
      <p style="color:#b8c99a;font-size:0.9em"><a href="/flag-for-review">Flag for moderator review</a>.</p>
    </div>
  `));
});

app.post('/render', (req, res) => {
  message = (req.body && req.body.message) || message;
  res.redirect('/card');
});

app.get('/card', (req, res) => {
  res.send(page('Card', `
    <div class="card">
      <h1>Your Card</h1>
      <div id="output" style="font-size:1.2em"></div>
      <p><a href="/">← back</a></p>
    </div>
    <script>
      // 🚨 MiniTemplate — evaluates {{...}} expressions with zero sandboxing.
      function renderTemplate(scopeObj, template) {
        return template.replace(/\\{\\{(.*?)\\}\\}/g, function(_, expr) {
          var fn = new Function('scope', 'with(scope){return (' + expr + ')}');
          return String(fn(scopeObj));
        });
      }
      document.getElementById('output').textContent =
        renderTemplate({ name: 'friend' }, ${JSON.stringify(message)});
    </script>
  `));
});

app.get('/flag-for-review', (req, res) => {
  res.json({ status: 'queued', message: 'A moderator will review this card shortly.' });
  visitAsAdmin(`http://localhost:${PORT}/card`).catch((e) => console.log('[bot error]', e.message));
});

async function visitAsAdmin(url) {
  const jar = new tough.CookieJar();
  jar.setCookieSync(`admin_session=${ADMIN_SECRET}`, url);
  const dom = await JSDOM.fromURL(url, {
    runScripts: 'dangerously',
    resources: 'usable',
    cookieJar: jar,
    beforeParse(window) {
      window.fetch = (input, init) => {
        const resolved = new URL(input, window.location.href).href;
        return fetch(resolved, init);
      };
    },
  });
  await new Promise((r) => setTimeout(r, 1500));
  dom.window.close();
}

app.get('/exfil', (req, res) => {
  const data = req.query.stolen || req.query.data || '';
  lastExfil = String(data).slice(0, 500);
  console.log('[exfil received]', lastExfil);
  if (!solved && lastExfil.includes(ADMIN_SECRET)) solved = true;
  res.json({ status: 'logged' });
});

app.get('/check-solve', (req, res) => {
  res.json({ solved, flag: solved ? 'FLAG{client_side_template_injection_easy_ok}' : null, last_exfil_seen: lastExfil });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[GreetMe] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[GreetMe] Visit http://localhost:' + PORT + ' to begin.\n');
});
