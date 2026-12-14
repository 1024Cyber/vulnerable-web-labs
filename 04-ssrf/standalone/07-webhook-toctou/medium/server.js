/**
 * web-labs :: 04-ssrf :: Webhook SSRF (TOCTOU) — Medium
 *
 * EventHook now validates the registered webhook's hostname — reject
 * anything that looks internal. Solid check, correctly implemented.
 * The problem is WHEN it runs: only once, at registration time. The
 * actual delivery, whenever the event eventually fires, never asks the
 * question again.
 *
 * This is a real, well-documented SSRF class: Time-Of-Check to
 * Time-Of-Use (TOCTOU). The most famous version is DNS rebinding — a
 * hostname that resolves to a safe IP when you validate it, then to an
 * internal IP by the time you actually use it, exploiting the DNS TTL
 * and the gap between checks. Real DNS rebinding needs attacker-
 * controlled DNS infrastructure to pull off, which isn't practical to
 * demonstrate in a self-contained local lab — but the underlying
 * lesson is simpler and just as real without it: **you don't control
 * what happens at the other end of a URL over time**, even a URL that
 * was completely legitimate when you checked it.
 *
 * 🚨 VULNERABLE: hostname is validated once, at registration. Delivery
 * time never re-checks anything — including what the registered
 * endpoint has started doing since.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');

const PORT = process.env.PORT || 12602;
const HOST = process.env.HOST || '0.0.0.0';
const INTERNAL_PORT = 19602;

// ─── Simulated internal-only service ────────────────────────────────────────
const internalApp = express();
internalApp.get('/orders/internal-ledger', (req, res) => {
  res.type('text/plain').send('FLAG{webhook_ssrf_toctou_retarget_medium_ok}');
});
http.createServer(internalApp).listen(INTERNAL_PORT, '127.0.0.1', () => {
  console.log(`[EventHook] (simulated internal ledger service listening on 127.0.0.1:${INTERNAL_PORT})`);
});

// ✅ FIXED — hostname validated once, at registration time.
function isInternalHost(hostname) {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1') return true;
  const octets = h.split('.').map(Number);
  if (octets.length === 4 && octets.every((n) => !isNaN(n))) {
    const [a] = octets;
    if (a === 127 || a === 10 || a === 0) return true;
  }
  return false;
}

// Represents "your own server" — an endpoint EventHook has no reason
// to think is dangerous, because at registration time, it isn't. You
// (the attacker) can reconfigure what it does at any point afterward —
// exactly as you could with your own real domain.
let myEndpointTarget = null; // null = behaves normally; set = redirects there

// ─── EventHook main app ──────────────────────────────────────────────────────
let webhookUrl = null;
const deliveryLog = [];

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — EventHook</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#141c14;color:#dcecdc}
    .wrap{max-width:720px;margin:40px auto;padding:0 16px}
    .card{background:#1e2b1e;border:1px solid #324a32;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.4em;margin:0 0 16px}
    input{padding:8px 10px;background:#141c14;border:1px solid #324a32;color:#dcecdc;border-radius:4px;width:70%;box-sizing:border-box}
    button{padding:8px 16px;background:#3d8b3d;border:1px solid #52ab52;color:#fff;border-radius:4px;cursor:pointer}
    a{color:#7fcc7f}
    pre{background:#141c14;border:1px solid #324a32;padding:12px;border-radius:4px;overflow-x:auto;font-size:0.85em;white-space:pre-wrap;word-break:break-all}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

app.get('/', (req, res) => {
  res.send(page('EventHook', `
    <div class="card">
      <h1>🪝 EventHook</h1>
      <p style="color:#8ba3bf">Register a webhook URL — we'll call it when an order completes.</p>
      <form method="POST" action="/register-webhook">
        <input name="url" placeholder="https://your-server.example.com/webhook">
        <button>Register</button>
      </form>
      <p style="color:#8ba3bf;font-size:0.9em">
        Registered: <code>${webhookUrl || '(none)'}</code> —
        <a href="/delivery-log">view delivery log</a>
      </p>
    </div>
  `));
});

// ✅ FIXED — validates the hostname once, at registration.
app.post('/register-webhook', (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return res.status(400).json({ error: 'invalid URL' });
  }
  if (isInternalHost(parsed.hostname)) {
    return res.status(403).json({ error: 'internal hosts are not allowed' });
  }

  webhookUrl = url;
  res.json({ status: 'registered', url: webhookUrl });
});

// Represents a URL on a server you legitimately own — passes
// validation trivially, since it isn't internal at registration time.
app.get('/my-endpoint', (req, res) => {
  if (myEndpointTarget) {
    return res.redirect(302, myEndpointTarget);
  }
  res.type('text/plain').send('ok — nothing interesting here (yet)');
});

// Represents you updating your own server's behavior, any time after
// registration — exactly like you could with a real domain you control.
app.post('/configure-my-endpoint', (req, res) => {
  const { redirectTo } = req.body || {};
  myEndpointTarget = redirectTo || null;
  res.json({ status: 'configured', redirectTo: myEndpointTarget });
});

// 🚨 VULNERABLE — delivery never re-checks anything about webhookUrl,
// including whatever it now actually does.
app.post('/trigger-event', async (req, res) => {
  if (!webhookUrl) return res.status(400).json({ error: 'no webhook registered' });

  const entry = { url: webhookUrl, at: new Date().toISOString() };
  try {
    const r = await fetch(webhookUrl);
    entry.status = r.status;
    entry.body = (await r.text()).slice(0, 1000);
  } catch (e) {
    entry.error = e.message;
  }
  deliveryLog.push(entry);
  res.json({ status: 'event fired', delivery: entry });
});

app.get('/delivery-log', (req, res) => {
  res.json({ deliveries: deliveryLog });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[EventHook] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[EventHook] Visit http://localhost:' + PORT + ' to begin.\n');
});
