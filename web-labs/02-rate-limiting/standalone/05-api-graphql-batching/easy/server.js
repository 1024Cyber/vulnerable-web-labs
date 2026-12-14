/**
 * web-labs :: 02-rate-limiting :: 05-api-graphql-batching (easy)
 * A computationally expensive search endpoint with no rate limiting.
 * Repeated calls can DoS the server or be used to enumerate data.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10401;
const HOST = '0.0.0.0';

// Simulate an "expensive" operation with a small in-memory dataset
const PRODUCTS = Array.from({ length: 1000 }, (_, i) => ({
  id: i + 1,
  name: `Product ${i + 1}`,
  secret: i === 42 ? 'FLAG{api_ratelimit_easy_ok}' : null,
}));

let callCount = 0;

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 🚨 No rate limit on an expensive search endpoint
app.get('/api/search', (req, res) => {
  callCount++;
  const q = (req.query.q || '').toLowerCase();
  // simulate expensive work
  const results = PRODUCTS.filter(p => p.name.toLowerCase().includes(q));
  res.json({ results: results.slice(0, 10), total: results.length, server_calls: callCount });
});

app.get('/api/product/:id', (req, res) => {
  callCount++;
  const p = PRODUCTS[parseInt(req.params.id) - 1];
  if (!p) return res.status(404).json({ error: 'not found' });
  res.json({ product: p, server_calls: callCount });
});

app.get('/', (req, res) => res.send(`
  <html><body style="font-family:sans-serif;max-width:700px;margin:60px auto;">
    <h1>ShopAPI — Product Search</h1>
    <p>Search endpoint: <code>GET /api/search?q=term</code></p>
    <p>Product detail: <code>GET /api/product/:id</code> (IDs 1–1000)</p>
    <p>Objective: Find the product with the hidden flag. No rate limit stopping you.</p>
    <p>Server calls so far: <strong id="n">-</strong></p>
    <script>fetch('/api/search').then(r=>r.json()).then(d=>document.getElementById('n').textContent=d.server_calls)</script>
  </body></html>
`));

app.listen(PORT, HOST, () => console.log(`[web-labs] API Rate Limit (easy) running at http://${HOST}:${PORT}`));
