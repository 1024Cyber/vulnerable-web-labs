/**
 * web-labs :: 02-rate-limiting :: 07-distributed-bypass (hard)
 *
 * IP is now pinned to the real socket (no header trust). Rate limit
 * key is a "device fingerprint" built from FIVE server-visible signals:
 *   1. Real socket IP (not spoofable)
 *   2. User-Agent
 *   3. Accept-Language
 *   4. Accept-Encoding
 *   5. X-Client-Version (a custom header the app's mobile SDK sends)
 *
 * The bypass: only #1 is genuinely immutable. Headers 2-5 are all
 * client-controlled. An attacker who identifies WHICH headers contribute
 * to the fingerprint can rotate any one of them to get a fresh counter
 * — they don't need to know all five, just one that changes the hash.
 *
 * The objective here is reconnaissance: figure out which headers the
 * app uses for its fingerprint, then rotate just those.
 * The /api/fingerprint endpoint echoes back what the server computed —
 * a realistic "debug" endpoint that shouldn't exist in production.
 */
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const PORT = process.env.PORT || 10603;
const HOST = '0.0.0.0';

const USERS = { admin: 'S3cret!' };
const counts = {};
const MAX = 5;

function fingerprint(req) {
  const ip = req.socket.remoteAddress;      // immutable
  const ua = req.headers['user-agent'] || '';           // rotatable
  const lang = req.headers['accept-language'] || '';    // rotatable
  const enc  = req.headers['accept-encoding'] || '';    // rotatable
  const ver  = req.headers['x-client-version'] || '';   // rotatable
  const raw  = `${ip}|${ua}|${lang}|${enc}|${ver}`;
  return { hash: crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16), components: { ip, ua, lang, enc, ver } };
}

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// 🔍 Debug endpoint — echoes the fingerprint (attackers use this to enumerate inputs)
app.get('/api/fingerprint', (req, res) => {
  const fp = fingerprint(req);
  res.json({ fingerprint: fp.hash, components: fp.components, note: 'This endpoint should not exist in production.' });
});

app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

app.post('/login', (req, res) => {
  const fp = fingerprint(req);
  const n = (counts[fp.hash] || 0) + 1;
  counts[fp.hash] = n;
  console.log(`[attempt] fp=${fp.hash} count=${n}`);

  if (n > MAX) return res.status(429).send(`Rate limited for fingerprint ${fp.hash}.`);

  const { username = '', password = '' } = req.body;
  if (USERS[username] === password) {
    return res.send(`
      <html><body style="font-family:sans-serif;max-width:600px;margin:60px auto;">
        <h1>Welcome, ${username}!</h1>
        <p style="color:green;"><b>FLAG{distributed_bypass_hard_ok}</b><br>
        You identified the fingerprint inputs via /api/fingerprint and rotated one to defeat the device-based rate limit.</p>
      </body></html>
    `);
  }

  res.status(401).send(`Wrong credentials. Fingerprint: ${fp.hash} | Attempts: ${n}/${MAX}. <a href="/login">Try again</a>`);
});

app.listen(PORT, HOST, () => console.log(`[web-labs] Distributed Bypass (hard) running at http://${HOST}:${PORT}`));
