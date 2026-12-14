/**
 * web-labs :: 04-ssrf :: Webhook SSRF (TOCTOU) — Easy
 *
 * EventHook — register a URL to be called when an order completes.
 * This is a structurally different SSRF source from every other lab in
 * this category: the fetch doesn't happen synchronously when you
 * submit the URL. It happens LATER, when an event fires — a real,
 * extremely common pattern (Stripe, GitHub, Shopify, and virtually
 * every SaaS platform with webhooks works exactly this way). That gap
 * in time between "you gave us a URL" and "we actually used it" turns
 * out to matter a lot for how an attacker can exploit it, which this
 * lab's medium and hard tiers explore.
 *
 * Real webhook platforms also show you delivery logs (status, response
 * body) for debugging — which, same as always, means this app's
 * "delivery log" feature can be used to read back what the SSRF'd
 * request actually got.
 *
 * 🚨 VULNERABLE: no restriction on the registered URL at all.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const http = require('http');

const PORT = process.env.PORT || 12601;
const HOST = process.env.HOST || '0.0.0.0';
const INTERNAL_PORT = 19601;

// ─── Simulated internal-only service ────────────────────────────────────────
const internalApp = express();
internalApp.get('/orders/internal-ledger', (req, res) => {
  res.type('text/plain').send('FLAG{webhook_ssrf_no_validation_easy_ok}');
});
http.createServer(internalApp).listen(INTERNAL_PORT, '127.0.0.1', () => {
  console.log(`[EventHook] (simulated internal ledger service listening on 127.0.0.1:${INTERNAL_PORT})`);
});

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

// 🚨 VULNERABLE — no restriction on the registered URL at all.
app.post('/register-webhook', (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required' });
  webhookUrl = url;
  res.json({ status: 'registered', url: webhookUrl });
});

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
  console.log(`\n[EventHook] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[EventHook] Visit http://localhost:' + PORT + ' to begin.\n');
});
