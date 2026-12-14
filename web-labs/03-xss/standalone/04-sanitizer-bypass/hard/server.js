/**
 * web-labs :: 03-xss :: Sanitizer Bypass — Hard
 *
 * CommentCraft's permalink bug is fixed — both the inline view and the
 * permalink page now render the same properly-sanitized content.
 *
 * But the team also added a "trusted embed" feature: admin-authored
 * HTML snippets (announcement banners, embedded widgets) are wrapped
 * in `{html}...{/html}` markers and intentionally skip sanitization —
 * because admins are trusted, and re-sanitizing their already-reviewed
 * markup would mangle it. The sanitizer function was updated to
 * recognize and skip over anything inside those markers. Nobody
 * restricted *who* could write a comment containing those markers in
 * the first place — the "trusted content" code path was built for
 * admin input, but it runs on every comment, from everyone.
 *
 * 🚨 VULNERABLE: content inside `{html}...{/html}` markers bypasses
 * sanitization entirely, and any user's comment can contain them.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { JSDOM } = require('jsdom');
const tough = require('tough-cookie');
const crypto = require('crypto');

const PORT = process.env.PORT || 11303;
const HOST = process.env.HOST || '0.0.0.0';

const ADMIN_SECRET = 'admin-' + crypto.randomBytes(8).toString('hex');
let solved = false;
let lastExfil = null;
const comments = []; // { id, content (sanitized) } — no raw copy stored anymore

// ✅ FIXED (permalink) — only ever stores/renders the sanitized value.
// 🚨 VULNERABLE (trusted embed) — {html}...{/html}-wrapped sections are
// deliberately excluded from sanitization, meant only for admin-authored
// content, but reachable from any comment at all.
function sanitize(html) {
  const TRUSTED_BLOCK = /\{html\}([\s\S]*?)\{\/html\}/g;
  const placeholders = [];
  let withoutTrusted = html.replace(TRUSTED_BLOCK, (match, inner) => {
    placeholders.push(inner); // 🚨 kept completely unsanitized
    return `\u0000${placeholders.length - 1}\u0000`;
  });

  withoutTrusted = withoutTrusted.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
  withoutTrusted = withoutTrusted.replace(/\son\w+\s*=\s*"[^"]*"/gi, '');
  withoutTrusted = withoutTrusted.replace(/\son\w+\s*=\s*'[^']*'/gi, '');
  withoutTrusted = withoutTrusted.replace(/\son\w+\s*=\s*[^\s>]+/gi, '');

  return withoutTrusted.replace(/\u0000(\d+)\u0000/g, (m, i) => placeholders[i]);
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
  const id = comments.length;
  comments.push({ id, content });
  res.redirect('/comments');
});

app.get('/comments', (req, res) => {
  const list = comments.map((c) => `<div class="comment">${c.content} <a href="/comments/${c.id}/permalink" style="font-size:0.8em">[permalink]</a></div>`).join('') || '<p style="color:#b39ddb">No comments yet.</p>';
  res.send(page('Comments', `<div class="card"><h1>Comments</h1>${list}<p><a href="/">← back</a></p></div>`));
});

// ✅ FIXED — uses the sanitized content now, same as the inline view.
app.get('/comments/:id/permalink', (req, res) => {
  const c = comments[parseInt(req.params.id, 10)];
  if (!c) return res.status(404).send('not found');
  res.send(`<!DOCTYPE html><html><body>${c.content}</body></html>`);
});

// Flag a specific comment (by id) for review — represents a user
// clicking "report" on one particular comment's permalink page.
app.get('/flag-for-review', (req, res) => {
  const id = req.query.id !== undefined ? req.query.id : comments.length - 1;
  if (!comments[id]) return res.status(400).json({ error: 'no such comment id' });
  res.json({ status: 'queued', message: `A moderator will review comment #${id}'s permalink shortly.` });
  visitAsAdmin(`http://localhost:${PORT}/comments/${id}/permalink`).catch((e) => console.log('[bot error]', e.message));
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
  res.json({ solved, flag: solved ? 'FLAG{sanitizer_trusted_embed_hard_ok}' : null, last_exfil_seen: lastExfil });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[CommentCraft] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[CommentCraft] Visit http://localhost:' + PORT + ' to begin.\n');
});
