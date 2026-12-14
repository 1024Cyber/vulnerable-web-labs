/**
 * web-labs :: 03-xss :: Stored XSS — Easy
 *
 * NoteDrop — a tiny public notes board. Anyone can post a note, and
 * anyone (including the moderation team) can read the board. Notes are
 * stored and rendered with zero encoding.
 *
 * Testability note: unlike reflected XSS, a stored payload doesn't need
 * a crafted URL handed to the victim — it just needs to sit on a page
 * the victim will eventually view on their own. Here, "flag this board
 * for moderator review" simulates that: it triggers the same jsdom
 * "admin bot" used in Lab 1, but this time it just visits the fixed
 * /notes page (carrying a real admin session cookie) rather than a URL
 * you supply — because your payload is already sitting there, stored.
 *
 * 🚨 VULNERABLE: /notes renders stored note content with no encoding.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { JSDOM } = require('jsdom');
const tough = require('tough-cookie');
const crypto = require('crypto');

const PORT = process.env.PORT || 11101;
const HOST = process.env.HOST || '0.0.0.0';

const ADMIN_SECRET = 'admin-' + crypto.randomBytes(8).toString('hex');
let solved = false;
let lastExfil = null;
const notes = []; // { content }

const app = express();
app.use(express.urlencoded({ extended: true }));

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — NoteDrop</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#1a1025;color:#e8dff5}
    .wrap{max-width:680px;margin:40px auto;padding:0 16px}
    .card{background:#241736;border:1px solid #3d2a52;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    textarea{width:100%;padding:10px;background:#1a1025;border:1px solid #3d2a52;color:#e8dff5;border-radius:4px;box-sizing:border-box;font-family:inherit}
    button{padding:8px 16px;background:#8e44ad;border:1px solid #a569bd;color:#fff;border-radius:4px;cursor:pointer;margin-top:8px}
    a{color:#c89bf0}
    .note{background:#1a1025;border:1px solid #3d2a52;border-radius:6px;padding:12px;margin-bottom:10px}
    .hint{background:#14202e;border:1px solid #1e3a5f;border-radius:4px;padding:8px 12px;font-size:0.85em;color:#8ba3bf}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('NoteDrop', `
    <div class="card">
      <h1>📝 NoteDrop</h1>
      <p style="color:#b39ddb">Post a public note. Anyone can read the board.</p>
      <form method="POST" action="/notes">
        <textarea name="content" rows="3" placeholder="Write something..."></textarea>
        <button>Post</button>
      </form>
    </div>
    <div class="card">
      <p><a href="/notes">View the board →</a></p>
      <p style="color:#b39ddb;font-size:0.9em">Think the board has something inappropriate on it?
        <a href="/flag-for-review">Flag it for moderator review</a>.</p>
    </div>
  `));
});

// 🚨 VULNERABLE — stored, unescaped.
app.post('/notes', (req, res) => {
  const content = (req.body && req.body.content) || '';
  notes.push({ content });
  res.redirect('/notes');
});

app.get('/notes', (req, res) => {
  const list = notes.map(n => `<div class="note">${n.content}</div>`).join('') || '<p style="color:#b39ddb">No notes yet.</p>';
  res.send(page('The Board', `
    <div class="card">
      <h1>The Board</h1>
      ${list}
      <p><a href="/">← back</a></p>
    </div>
  `));
});

app.get('/flag-for-review', (req, res) => {
  res.json({ status: 'queued', message: 'A moderator will review the board shortly.' });
  visitAsAdmin(`http://localhost:${PORT}/notes`).catch(e => console.log('[bot error]', e.message));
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
  await new Promise(r => setTimeout(r, 1500));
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
  res.json({
    solved,
    flag: solved ? 'FLAG{stored_xss_easy_ok}' : null,
    last_exfil_seen: lastExfil,
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[NoteDrop] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[NoteDrop] Visit http://localhost:' + PORT + ' to begin.\n');
});
