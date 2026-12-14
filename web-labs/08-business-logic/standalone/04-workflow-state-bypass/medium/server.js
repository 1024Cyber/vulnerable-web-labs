/**
 * web-labs :: 08-business-logic :: Workflow/State Machine Bypass — Medium
 *
 * Shipping now checks the order's status — but it checks that status
 * ISN'T "created", instead of checking that it specifically IS "paid".
 * Those aren't the same thing: a cancelled order is also "not created".
 *
 * 🚨 VULNERABLE: cancel an order, then ship the cancelled order.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16302;
const HOST = process.env.HOST || '0.0.0.0';

const orders = { 1: { id: 1, status: 'created', item: 'Laptop' } };

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>📦 OrderFlow — Workflow Bypass (Medium)</h1>
    <p>Order 1 is "created". POST /api/orders/1/cancel, then POST /api/orders/1/ship.</p>
  </body></html>`);
});

app.get('/api/orders/:id', (req, res) => {
  const order = orders[req.params.id];
  if (!order) return res.status(404).json({ error: 'not found' });
  res.json(order);
});

app.post('/api/orders/:id/cancel', (req, res) => {
  const order = orders[req.params.id];
  if (!order) return res.status(404).json({ error: 'not found' });
  order.status = 'cancelled';
  res.json({ status: 'ok', order });
});

// 🚨 VULNERABLE — checks status !== 'created', not status === 'paid'.
app.post('/api/orders/:id/ship', (req, res) => {
  const order = orders[req.params.id];
  if (!order) return res.status(404).json({ error: 'not found' });
  if (order.status === 'created') {
    return res.status(400).json({ error: 'order has not been paid yet' });
  }
  order.status = 'shipped';
  const result = { status: 'ok', order };
  if (order.status === 'shipped') result.flag = 'FLAG{workflow_bypass_medium_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[OrderFlow] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[OrderFlow] Visit http://localhost:' + PORT + ' to begin.\n');
});
