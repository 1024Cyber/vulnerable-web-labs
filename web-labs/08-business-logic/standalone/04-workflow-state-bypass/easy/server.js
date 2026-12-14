/**
 * web-labs :: 08-business-logic :: Workflow/State Machine Bypass — Easy
 *
 * OrderFlow orders move through created → paid → shipped → delivered.
 * The "mark as shipped" endpoint never checks the order's current
 * state at all.
 *
 * 🚨 VULNERABLE: POST /api/orders/:id/ship works on a freshly-created,
 * never-paid order.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 16301;
const HOST = process.env.HOST || '0.0.0.0';

const orders = { 1: { id: 1, status: 'created', item: 'Laptop' } };

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>📦 OrderFlow — Workflow Bypass (Easy)</h1>
    <p>Order 1 is "created" (unpaid). POST /api/orders/1/ship</p>
  </body></html>`);
});

app.get('/api/orders/:id', (req, res) => {
  const order = orders[req.params.id];
  if (!order) return res.status(404).json({ error: 'not found' });
  res.json(order);
});

// 🚨 VULNERABLE — no check on the order's current status at all.
app.post('/api/orders/:id/ship', (req, res) => {
  const order = orders[req.params.id];
  if (!order) return res.status(404).json({ error: 'not found' });
  order.status = 'shipped';
  const result = { status: 'ok', order };
  if (order.status === 'shipped') result.flag = 'FLAG{workflow_bypass_easy_ok}';
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[OrderFlow] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[OrderFlow] Visit http://localhost:' + PORT + ' to begin.\n');
});
