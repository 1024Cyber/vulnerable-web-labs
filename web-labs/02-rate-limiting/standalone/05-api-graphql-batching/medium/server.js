/**
 * web-labs :: 02-rate-limiting :: 05-api-graphql-batching (medium)
 *
 * The search endpoint now requires an API key and is rate-limited:
 * 10 requests per minute per API key. The bug: the /api/keys endpoint
 * that issues API keys has no rate limit of its own. An attacker can
 * create unlimited keys and rotate through them — each one starts with
 * a fresh counter. This matches a real pattern where teams add auth +
 * rate-limiting to the sensitive endpoint but forget to protect the
 * key-issuance endpoint itself.
 */
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const PORT = process.env.PORT || 10402;
const HOST = '0.0.0.0';
const MAX_PER_MIN = 10;

const PRODUCTS = Array.from({ length: 500 }, (_, i) => ({
  id: i + 1, name: `Product ${i + 1}`,
  secret: i === 77 ? 'FLAG{api_ratelimit_medium_ok}' : null,
}));

const apiKeys = {};   // key -> { created, count, windowStart }
let keyCount = 0;

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 🚨 No rate limit on key creation
app.post('/api/keys', (req, res) => {
  const key = crypto.randomBytes(8).toString('hex');
  apiKeys[key] = { count: 0, windowStart: Date.now() };
  keyCount++;
  console.log(`[KEY #${keyCount}] issued: ${key}`);
  res.json({ api_key: key, limit: `${MAX_PER_MIN} requests/min`, total_keys_issued: keyCount });
});

app.get('/api/product/:id', (req, res) => {
  const key = req.headers['x-api-key'];
  if (!key || !apiKeys[key]) return res.status(401).json({ error: 'Valid X-Api-Key header required. POST /api/keys to get one.' });

  const entry = apiKeys[key];
  const now = Date.now();
  if (now - entry.windowStart > 60_000) { entry.count = 0; entry.windowStart = now; }
  entry.count++;
  if (entry.count > MAX_PER_MIN) return res.status(429).json({ error: 'Rate limit exceeded for this key. Get a new key: POST /api/keys' });

  const p = PRODUCTS[parseInt(req.params.id) - 1];
  if (!p) return res.status(404).json({ error: 'not found' });
  res.json({ product: p, key_usage: `${entry.count}/${MAX_PER_MIN}` });
});

app.get('/', (req, res) => res.send(`
  <html><body style="font-family:sans-serif;max-width:700px;margin:60px auto;">
    <h1>ShopAPI — Rate-Limited (Medium)</h1>
    <p>Get a key: <code>POST /api/keys</code></p>
    <p>Search products: <code>GET /api/product/:id</code> with <code>X-Api-Key</code> header (IDs 1–500, limit 10/min/key)</p>
    <p>Objective: Find the flagged product. Keys are free and unlimited.</p>
  </body></html>
`));

app.listen(PORT, HOST, () => console.log(`[web-labs] API Rate Limit (medium) running at http://${HOST}:${PORT}`));
