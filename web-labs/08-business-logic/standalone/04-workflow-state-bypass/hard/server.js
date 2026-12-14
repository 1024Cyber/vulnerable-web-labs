/**
 * web-labs :: 08-business-logic :: Workflow/State Machine Bypass — Hard
 *
 * Shipping now correctly requires `status === 'paid'` — the medium
 * tier's trick is closed. The payment-confirmation endpoint itself is
 * the actual weak link: it's meant to be called by a payment
 * processor's webhook after a real charge succeeds, but it just
 * trusts whatever `confirmed` flag the CALLER sends — no signature,
 * no verification that a real payment ever happened.
 *
 * 🚨 VULNERABLE: POST /api/orders/:id/confirm-payment {"confirmed":true}
 * marks an order paid with zero evidence any money moved.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16303;
const HOST = process.env.HOST || '0.0.0.0';

const orders = { 1: { id: 1, status: 'created', item: 'Laptop' } };

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>📦 OrderFlow — Workflow Bypass (Hard)</h1>
    <p>POST /api/orders/1/confirm-payment {"confirmed":true}, then POST /api/orders/1/ship.</p>
  </body></html>`);
});

app.get('/api/orders/:id', (req, res) => {
  const order = orders[req.params.id];
  if (!order) return res.status(404).json({ error: 'not found' });
  res.json(order);
});

// 🚨 VULNERABLE — meant to be called only by a trusted payment
// processor's webhook; instead it just trusts the caller directly.
app.post('/api/orders/:id/confirm-payment', (req, res) => {
  const order = orders[req.params.id];
  if (!order) return res.status(404).json({ error: 'not found' });
  if ((req.body && req.body.confirmed) === true) {
    order.status = 'paid';
  }
  res.json({ status: 'ok', order });
});

// ✅ genuinely checks for 'paid' specifically now.
app.post('/api/orders/:id/ship', (req, res) => {
  const order = orders[req.params.id];
  if (!order) return res.status(404).json({ error: 'not found' });
  if (order.status !== 'paid') {
    return res.status(400).json({ error: 'order is not paid' });
  }
  order.status = 'shipped';
  const result = { status: 'ok', order };
  if (order.status === 'shipped') result.flag = 'FLAG{workflow_bypass_hard_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[OrderFlow] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[OrderFlow] Visit http://localhost:' + PORT + ' to begin.\n');
});
