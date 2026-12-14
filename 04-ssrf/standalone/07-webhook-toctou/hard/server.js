/**
 * web-labs :: 04-ssrf :: Webhook SSRF (TOCTOU) — Hard
 *
 * EventHook closed the medium-tier gap properly: the hostname is now
 * re-validated again immediately before every delivery, not just at
 * registration. Re-registering the retarget trick from the medium tier
 * gets caught — mostly.
 *
 * The re-check still only ever looks at the ONE URL you registered.
 * If that URL's owner (you) responds with a redirect, the actual fetch
 * follows it exactly as before — and nothing re-validates the redirect
 * target, because as far as the code is concerned, there's only ever
 * been one URL to check in the first place. The TOCTOU fix and the
 * redirect-following gap are two completely different bugs, and fixing
 * one does nothing for the other.
 *
 * 🚨 VULNERABLE: re-validation re-checks the registered URL's hostname
 * right before delivery — genuinely closing the medium-tier gap — but
 * the delivery fetch still follows redirects with no validation of
 * where they lead.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');

const PORT = process.env.PORT || 12603;
const HOST = process.env.HOST || '0.0.0.0';
const INTERNAL_PORT = 19603;

// ─── Simulated internal-only service ────────────────────────────────────────
const internalApp = express();
internalApp.get('/orders/internal-ledger', (req, res) => {
  res.type('text/plain').send('FLAG{webhook_ssrf_toctou_redirect_hard_ok}');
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

// ✅ FIXED (TOCTOU) — re-validates the registered URL's own hostname
// again, right before every delivery, not just at registration.
// 🚨 STILL VULNERABLE — only the registered URL's hostname is
// re-checked. The fetch still follows redirects by default, and
// nothing re-validates wherever a redirect from that (legitimately
// re-validated) host actually leads.
app.post('/trigger-event', async (req, res) => {
  if (!webhookUrl) return res.status(400).json({ error: 'no webhook registered' });

  let parsed;
  try {
    parsed = new URL(webhookUrl);
  } catch {
    return res.status(400).json({ error: 'registered URL is no longer valid' });
  }
  if (isInternalHost(parsed.hostname)) {
    return res.status(403).json({ error: 'registered host is now internal — delivery blocked' });
  }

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
  console.log(`\n[EventHook] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[EventHook] Visit http://localhost:' + PORT + ' to begin.\n');
});
