/**
 * web-labs :: 03-xss :: Sanitizer Bypass — Easy
 *
 * CommentCraft — a rich-text comment system. Unlike Labs 1-2's naive
 * tag blacklist, this one uses a real allowlist-based sanitizer: only
 * specific tags are permitted at all, and a specific list of
 * "dangerous" attributes gets stripped from them. This is the
 * fundamentally more correct approach (allowlists fail closed) — but
 * it's only as good as how complete that attribute list actually is.
 *
 * Testability note: same jsdom "admin bot" pattern as the earlier XSS
 * labs — see Lab 1 Easy's README for why.
 *
 * 🚨 VULNERABLE: the attribute denylist strips `onclick` and `onerror`
 * but never considered `onload` or `ontoggle` — both of which fire
 * automatically with zero user interaction on an allowed tag.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { JSDOM } = require('jsdom');
const tough = require('tough-cookie');
const crypto = require('crypto');

const PORT = process.env.PORT || 11301;
const HOST = process.env.HOST || '0.0.0.0';

const ADMIN_SECRET = 'admin-' + crypto.randomBytes(8).toString('hex');
let solved = false;
let lastExfil = null;
const comments = [];

// 🚨 Allowlists the TAGS correctly, but the attribute denylist is
// incomplete — only strips two of many event-handler attributes.
const STRIPPED_ATTRS = ['onclick', 'onerror'];

function sanitize(html) {
  let out = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
  for (const attr of STRIPPED_ATTRS) {
    out = out.replace(new RegExp(`${attr}\\s*=\\s*"[^"]*"`, 'gi'), '');
    out = out.replace(new RegExp(`${attr}\\s*=\\s*'[^']*'`, 'gi'), '');
  }
  return out;
}

const app = express();
app.use(express.urlencoded({ extended: true }));

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — CommentCraft</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#1a1420;color:#ecdff5}
    .wrap{max-width:680px;margin:40px auto;padding:0 16px}
    .card{background:#241b2e;border:1px solid #42304f;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    textarea{width:100%;height:100px;padding:10px;background:#1a1420;border:1px solid #42304f;color:#ecdff5;border-radius:4px;box-sizing:border-box;font-family:monospace;font-size:0.85em}
    button{padding:8px 16px;background:#9b5de5;border:1px solid #b983f0;color:#fff;border-radius:4px;cursor:pointer;margin-top:8px}
    a{color:#c89bf0}
    .comment{background:#1a1420;border:1px solid #42304f;border-radius:6px;padding:12px;margin-bottom:10px}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('CommentCraft', `
    <div class="card">
      <h1>💬 CommentCraft</h1>
      <p style="color:#b39ddb">Rich-text comments — some HTML tags allowed (b, i, u, a, svg, details).</p>
      <form method="POST" action="/comments">
        <textarea name="content" placeholder="Write something... HTML allowed"></textarea>
        <button>Post</button>
      </form>
    </div>
    <div class="card">
      <p><a href="/comments">View the board →</a></p>
      <p style="color:#b39ddb;font-size:0.9em"><a href="/flag-for-review">Flag it for moderator review</a>.</p>
    </div>
  `));
});

app.post('/comments', (req, res) => {
  const content = sanitize((req.body && req.body.content) || '');
  comments.push({ content });
  res.redirect('/comments');
});

app.get('/comments', (req, res) => {
  const list = comments.map((c) => `<div class="comment">${c.content}</div>`).join('') || '<p style="color:#b39ddb">No comments yet.</p>';
  res.send(page('Comments', `<div class="card"><h1>Comments</h1>${list}<p><a href="/">← back</a></p></div>`));
});

app.get('/flag-for-review', (req, res) => {
  res.json({ status: 'queued', message: 'A moderator will review the board shortly.' });
  visitAsAdmin(`http://localhost:${PORT}/comments`).catch((e) => console.log('[bot error]', e.message));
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
  res.json({ solved, flag: solved ? 'FLAG{sanitizer_bypass_easy_ok}' : null, last_exfil_seen: lastExfil });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[CommentCraft] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[CommentCraft] Visit http://localhost:' + PORT + ' to begin.\n');
});
