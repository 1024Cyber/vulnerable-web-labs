/**
 * web-labs :: 03-xss :: SVG Upload Stored XSS — Hard
 *
 * AvatarHub's denylist is genuinely comprehensive now — it also
 * strips (rather than just rejects) `ontoggle`, closing the medium
 * tier's gap. The scanner doesn't just check for these substrings
 * anymore; it actively removes them from the upload before storing it.
 *
 * The bug is the exact same class as the hard tier of Lab 2 (Stored
 * XSS) — single-pass keyword removal, applied here to event-handler
 * names instead of "script". If removing one match causes the
 * surrounding text to butt together and reform the same keyword, that
 * reconstructed keyword was never re-scanned, because the replace call
 * already finished. Same root cause, different context: this time it's
 * a file-upload content scanner rather than a comment filter — this
 * exact class of bug shows up in plenty of real malware/content
 * scanners that "clean" a file by stripping bad patterns once, rather
 * than parsing it properly.
 *
 * 🚨 VULNERABLE: single-pass substring removal, not recursive.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { JSDOM } = require('jsdom');
const tough = require('tough-cookie');
const crypto = require('crypto');

const PORT = process.env.PORT || 11403;
const HOST = process.env.HOST || '0.0.0.0';

const ADMIN_SECRET = 'admin-' + crypto.randomBytes(8).toString('hex');
let solved = false;
let lastExfil = null;
let storedAvatarSvg = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="20" cx="25" cy="25" fill="gray"/></svg>'; // default placeholder

const app = express();
app.use(express.text({ type: ['image/svg+xml', 'text/plain', 'application/octet-stream'], limit: '100kb' }));
app.use(express.urlencoded({ extended: true }));

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — AvatarHub</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#1c1424;color:#f0e6f8}
    .wrap{max-width:680px;margin:40px auto;padding:0 16px}
    .card{background:#271a30;border:1px solid #452f54;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    textarea{width:100%;height:100px;padding:10px;background:#1c1424;border:1px solid #452f54;color:#f0e6f8;border-radius:4px;box-sizing:border-box;font-family:monospace;font-size:0.8em}
    button{padding:8px 16px;background:#b357d9;border:1px solid #cc7ff0;color:#fff;border-radius:4px;cursor:pointer;margin-top:8px}
    a{color:#dba8f0}
    #avatar svg{width:50px;height:50px}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('AvatarHub', `
    <div class="card">
      <h1>🖼️ AvatarHub</h1>
      <p style="color:#c9a8dd">Upload an SVG avatar — it'll be inlined on your profile so it can be recolored via CSS.</p>
      <form method="POST" action="/upload-avatar">
        <textarea name="svg" placeholder="&lt;svg xmlns=...&gt;...&lt;/svg&gt;"></textarea>
        <button>Upload</button>
      </form>
      <p><a href="/profile">View profile →</a></p>
      <p style="color:#c9a8dd;font-size:0.9em"><a href="/flag-for-review">Flag profile for moderator review</a>.</p>
    </div>
  `));
});

// 🚨 VULNERABLE — strips each keyword in a single pass. Removing one
// match can cause the text on either side to butt together and
// reform the very keyword that was just "removed" — and since this
// never re-scans its own output, that reconstituted keyword survives.
function cleanUpload(input) {
  let out = input;
  for (const word of ['script', 'onload', 'onerror', 'onclick', 'ontoggle']) {
    out = out.replace(new RegExp(word, 'gi'), '');
  }
  return out;
}

app.post('/upload-avatar', (req, res) => {
  const svg = typeof req.body === 'string' ? req.body : (req.body && req.body.svg) || '';
  if (!svg) return res.status(400).json({ error: 'svg body is required' });

  storedAvatarSvg = cleanUpload(svg);
  res.redirect('/profile');
});

app.get('/profile', (req, res) => {
  res.send(page('Profile', `
    <div class="card">
      <h1>Your Profile</h1>
      <div id="avatar"></div>
      <p><a href="/">← back</a></p>
    </div>
    <script>
      document.getElementById('avatar').innerHTML = ${JSON.stringify(storedAvatarSvg)};
    </script>
  `));
});

app.get('/flag-for-review', (req, res) => {
  res.json({ status: 'queued', message: 'A moderator will review this profile shortly.' });
  visitAsAdmin(`http://localhost:${PORT}/profile`).catch((e) => console.log('[bot error]', e.message));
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
  res.json({ solved, flag: solved ? 'FLAG{svg_upload_stored_xss_hard_ok}' : null, last_exfil_seen: lastExfil });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[AvatarHub] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[AvatarHub] Visit http://localhost:' + PORT + ' to begin.\n');
});
