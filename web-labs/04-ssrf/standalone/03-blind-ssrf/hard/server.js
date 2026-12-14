/**
 * web-labs :: 04-ssrf :: Blind SSRF — Hard
 *
 * StatusPinger's team closed the timing side-channel too: every
 * response now takes a uniform, fixed amount of time no matter what
 * happened underneath. Properly done this time — no measurable timing
 * difference between a closed port, an open-but-irrelevant port, and
 * the real internal target.
 *
 * But the internal admin service does one more thing when it's
 * contacted: it logs the hit, and that log is surfaced on this app's
 * own (completely legitimate, unrelated-seeming) operations status
 * page — the kind of internal dashboard ops teams genuinely want, that
 * nobody thought to connect back to "could this leak SSRF results."
 * Any observable side effect of a blind request — a counter, a log, a
 * changed timestamp, a queue depth — is a side channel, whether or not
 * anyone designed it to be one.
 *
 * 🚨 VULNERABLE: response timing is genuinely normalized now, but a
 * separate, legitimate monitoring endpoint exposes whether the
 * internal service was actually contacted.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');

const PORT = process.env.PORT || 12203;
const HOST = process.env.HOST || '0.0.0.0';

// The real internal admin service — still does its own internal work
// before responding, but that no longer matters externally (see below).
const INTERNAL_PORT = 19003;
// A decoy, ordinary internal service — doesn't touch the hit counter.
const DECOY_PORT = 19013;
let secretPortProbedSuccessfully = false;
let internalServiceHitCount = 0;

http.createServer((req, res) => {
  internalServiceHitCount++;
  setTimeout(() => res.end('internal service — not for public use'), 1500);
}).listen(INTERNAL_PORT, '127.0.0.1', () => {
  console.log(`[StatusPinger] (internal admin service quietly listening on 127.0.0.1:${INTERNAL_PORT})`);
});

http.createServer((req, res) => {
  res.end('just a normal internal service, nothing interesting here');
}).listen(DECOY_PORT, '127.0.0.1', () => {
  console.log(`[StatusPinger] (decoy internal service listening on 127.0.0.1:${DECOY_PORT})`);
});

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — StatusPinger</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#141a1f;color:#d6e2e8}
    .wrap{max-width:720px;margin:40px auto;padding:0 16px}
    .card{background:#1c252c;border:1px solid #30424d;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    input{padding:8px 10px;background:#141a1f;border:1px solid #30424d;color:#d6e2e8;border-radius:4px;box-sizing:border-box}
    button{padding:8px 16px;background:#2993a3;border:1px solid #39b8ca;color:#fff;border-radius:4px;cursor:pointer}
    a{color:#6fd0e0}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('StatusPinger', `
    <div class="card">
      <h1>📡 StatusPinger</h1>
      <p style="color:#8ba3bf">Check whether a host:port is reachable from our network.</p>
      <form method="POST" action="/ping-service">
        <input name="host" placeholder="host" value="localhost">
        <input name="port" placeholder="port" value="80">
        <button>Ping</button>
      </form>
    </div>
  `));
});

// ✅ FIXED (timing) — every response is normalized to a fixed total
// duration, regardless of what the probe actually did.
const NORMALIZED_RESPONSE_MS = 2000;

app.post('/ping-service', (req, res) => {
  const { host, port } = req.body || {};
  const p = parseInt(port, 10);
  if (!host || !p || p < 1 || p > 65535) {
    return res.status(400).json({ error: 'host and a valid port are required' });
  }

  const started = Date.now();
  const respond = () => {
    const elapsed = Date.now() - started;
    const remaining = Math.max(0, NORMALIZED_RESPONSE_MS - elapsed);
    setTimeout(() => res.json({ status: 'checked' }), remaining);
  };

  const probe = http.get({ host, port: p, path: '/', timeout: 3000 }, (pres) => {
    let data = '';
    pres.on('data', (c) => (data += c));
    pres.on('end', () => {
      if (p === INTERNAL_PORT && (host === 'localhost' || host === '127.0.0.1')) {
        secretPortProbedSuccessfully = true;
      }
      respond();
    });
  });
  probe.on('timeout', () => { probe.destroy(); respond(); });
  probe.on('error', () => respond());
});

// 🚨 A genuinely separate, legitimate feature — ops wanted visibility
// into internal service load. Nobody connected this to the ping tool.
app.get('/ops/status-page', (req, res) => {
  res.json({ internal_admin_service_hits: internalServiceHitCount });
});

app.get('/check-solve', (req, res) => {
  res.json({
    solved: secretPortProbedSuccessfully,
    flag: secretPortProbedSuccessfully ? 'FLAG{blind_ssrf_side_channel_hard_ok}' : null,
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[StatusPinger] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[StatusPinger] Visit http://localhost:' + PORT + ' to begin.\n');
});
