/**
 * web-labs :: 04-ssrf :: Blind SSRF — Easy
 *
 * StatusPinger — an internal uptime-monitoring tool. You give it a
 * host and port, it tries to open a TCP connection, and tells you
 * whether it got through. No response body is ever relayed back — this
 * is "blind" SSRF: you can't read any data through this channel, only
 * learn a single bit of information (reachable or not) per probe.
 *
 * That's still a real vulnerability with real impact. An attacker who
 * can make the server attempt connections to arbitrary internal
 * host:port combinations can port-scan your private network from the
 * outside — discovering exactly which internal services exist and
 * where, which is often the first step toward a much bigger attack.
 * This is one of the most commonly reported real-world SSRF variants,
 * precisely because so many legitimate features ("check if this URL is
 * up", "verify this webhook endpoint", "test connectivity") only ever
 * need to report success/failure, never the actual response.
 *
 * There's an internal admin service running on this machine, on an
 * unusual port, that isn't documented or linked anywhere. Find it.
 *
 * 🚨 VULNERABLE: /ping-service attempts a TCP connection to any
 * host:port you specify and directly reports whether it succeeded.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const net = require('net');
const http = require('http');

const PORT = process.env.PORT || 12201;
const HOST = process.env.HOST || '0.0.0.0';

// The "internal admin service" — not linked anywhere, just listening.
const INTERNAL_PORT = 19001;
let secretPortProbedSuccessfully = false;

http.createServer((req, res) => {
  res.end('internal service — not for public use');
}).listen(INTERNAL_PORT, '127.0.0.1', () => {
  console.log(`[StatusPinger] (internal admin service quietly listening on 127.0.0.1:${INTERNAL_PORT})`);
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

// 🚨 VULNERABLE — attempts a raw TCP connect to any host:port given,
// and tells you directly whether it succeeded. No allowlist, no
// restriction on target at all.
app.post('/ping-service', (req, res) => {
  const { host, port } = req.body || {};
  const p = parseInt(port, 10);
  if (!host || !p || p < 1 || p > 65535) {
    return res.status(400).json({ error: 'host and a valid port are required' });
  }

  const socket = net.createConnection({ host, port: p, timeout: 800 });
  const finish = (reachable) => {
    socket.destroy();
    if (reachable && p === INTERNAL_PORT && (host === 'localhost' || host === '127.0.0.1')) {
      secretPortProbedSuccessfully = true;
    }
    res.json({ reachable });
  };
  socket.on('connect', () => finish(true));
  socket.on('timeout', () => finish(false));
  socket.on('error', () => finish(false));
});

app.get('/check-solve', (req, res) => {
  res.json({
    solved: secretPortProbedSuccessfully,
    flag: secretPortProbedSuccessfully ? 'FLAG{blind_ssrf_port_scan_easy_ok}' : null,
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[StatusPinger] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[StatusPinger] Visit http://localhost:' + PORT + ' to begin.\n');
});
