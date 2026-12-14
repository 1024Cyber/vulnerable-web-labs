/**
 * web-labs :: 04-ssrf :: Blind SSRF — Medium
 *
 * StatusPinger's team noticed the easy-tier bug (a direct true/false
 * oracle lets you port-scan the internal network) and "fixed" it: the
 * response is now identical no matter what happens — always the same
 * generic `{status: "checked"}`. Problem solved?
 *
 * Not quite. The HTTP response you get back still takes exactly as
 * long as the probe itself took server-side. A request that waits on a
 * slow internal service before it can even generate that identical
 * response is, itself, observably slower than one that fails
 * instantly. Removing information from the response body doesn't
 * remove the information carried by *when* that response arrives —
 * this is the same class of bug as timing-based blind SQL injection,
 * applied to SSRF instead.
 *
 * 🚨 VULNERABLE: the probe waits for a full HTTP response (not just a
 * TCP handshake) before replying — so response latency alone reveals
 * whether the target was actually reached.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');

const PORT = process.env.PORT || 12202;
const HOST = process.env.HOST || '0.0.0.0';

// The real internal admin service — deliberately slow to respond
// (representing real internal auth/logging work it does first).
const INTERNAL_PORT = 19002;
// A decoy, ordinary internal service that responds instantly — proves
// the delay you're measuring is specific to the real target, not just
// "anything open on this network is slow."
const DECOY_PORT = 19012;
let secretPortProbedSuccessfully = false;

http.createServer((req, res) => {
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

// 🚨 VULNERABLE — the response body gives away nothing, but this
// handler waits for the probe's FULL response (not just a TCP
// handshake) before it can reply to you at all. How long that takes is
// itself observable, no matter what the body says.
app.post('/ping-service', (req, res) => {
  const { host, port } = req.body || {};
  const p = parseInt(port, 10);
  if (!host || !p || p < 1 || p > 65535) {
    return res.status(400).json({ error: 'host and a valid port are required' });
  }

  const probe = http.get({ host, port: p, path: '/', timeout: 3000 }, (pres) => {
    let data = '';
    pres.on('data', (c) => (data += c));
    pres.on('end', () => {
      if (p === INTERNAL_PORT && (host === 'localhost' || host === '127.0.0.1')) {
        secretPortProbedSuccessfully = true;
      }
      res.json({ status: 'checked' });
    });
  });
  probe.on('timeout', () => { probe.destroy(); res.json({ status: 'checked' }); });
  probe.on('error', () => res.json({ status: 'checked' }));
});

app.get('/check-solve', (req, res) => {
  res.json({
    solved: secretPortProbedSuccessfully,
    flag: secretPortProbedSuccessfully ? 'FLAG{blind_ssrf_timing_medium_ok}' : null,
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[StatusPinger] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[StatusPinger] Visit http://localhost:' + PORT + ' to begin.\n');
});
