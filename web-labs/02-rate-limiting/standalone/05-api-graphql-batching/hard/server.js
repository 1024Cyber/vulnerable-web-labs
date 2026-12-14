/**
 * web-labs :: 02-rate-limiting :: 05-api-graphql-batching (hard)
 *
 * A real GraphQL API. The rate limiter correctly closes the key-issuance
 * bug (keys now require email verification — not implemented here, but
 * the endpoint itself is rate-limited). The remaining bug:
 *
 * The rate limiter counts HTTP REQUESTS. One GraphQL request can carry
 * multiple operations using query ALIASES. Sending 100 alias operations
 * in a single POST to /graphql counts as 1 request to the rate limiter
 * while the resolver runs 100 times server-side.
 *
 * Grounded in: OWASP GraphQL Cheat Sheet (2024), "Batching Attack" /
 * "Query Depth" section; Checkmarx writeup on GraphQL security testing
 * (Jan 2025). This is the same root cause as the Instagram 2FA bypass
 * that used alias batching to send thousands of OTP guesses as a single
 * HTTP request.
 *
 * The flag is hidden in one of 200 user records. With the rate limit
 * at 5 requests/minute, sequential querying would take 40 minutes.
 * A single alias-batched request resolves all 200 at once.
 */
const express = require('express');
const path = require('path');
const PORT = process.env.PORT || 10403;
const HOST = '0.0.0.0';

// Simple in-memory dataset
const USERS = Array.from({ length: 200 }, (_, i) => ({
  id: i + 1,
  name: `User ${i + 1}`,
  email: `user${i + 1}@lab.local`,
  secret: i === 131 ? 'FLAG{graphql_batching_hard_ok}' : null,
}));

const reqCounts = {};
const MAX_REQS_PER_MIN = 5;

function getIp(req) { return req.socket.remoteAddress; }
function checkRateLimit(ip) {
  const now = Date.now();
  if (!reqCounts[ip] || now - reqCounts[ip].windowStart > 60_000) {
    reqCounts[ip] = { count: 0, windowStart: now };
  }
  return ++reqCounts[ip].count <= MAX_REQS_PER_MIN;
}

// Minimal GraphQL-like endpoint — handles query strings with aliases
// without a full GraphQL library (keeps the dep surface small for the lab)
function parseAndResolve(query) {
  // Match alias patterns like: u1: user(id: 1) { id name email secret }
  const aliasRe = /(\w+)\s*:\s*user\s*\(\s*id\s*:\s*(\d+)\s*\)\s*\{[^}]+\}/g;
  const results = {};
  let match;
  while ((match = aliasRe.exec(query)) !== null) {
    const [, alias, idStr] = match;
    const id = parseInt(idStr);
    const user = USERS[id - 1] || null;
    results[alias] = user;
  }
  return results;
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 🚨 Rate limit counts HTTP requests, not GraphQL operations inside them
app.post('/graphql', (req, res) => {
  const ip = getIp(req);
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ errors: [{ message: 'Rate limit: 5 requests/minute.' }] });
  }

  const { query } = req.body || {};
  if (!query) return res.status(400).json({ errors: [{ message: 'No query provided.' }] });

  const data = parseAndResolve(query);
  const opCount = Object.keys(data).length;
  console.log(`[GraphQL] ip=${ip} HTTP_request=1 operations=${opCount} requests_this_min=${reqCounts[ip]?.count}`);
  res.json({ data });
});

app.get('/', (req, res) => res.send(`
  <html><head><meta charset="UTF-8"><title>GraphQL Lab</title></head>
  <body style="font-family:sans-serif;max-width:800px;margin:40px auto;">
    <h1>GraphQL API — Rate Limiting (Hard)</h1>
    <p>Endpoint: <code>POST /graphql</code> (Content-Type: application/json)</p>
    <p>Rate limit: <strong>5 HTTP requests/minute</strong>. Query 200 users to find the flag.</p>
    <h3>Normal query (1 user per request):</h3>
    <pre>{ "query": "u1: user(id: 1) { id name email secret }" }</pre>
    <h3>Hint: try alias batching — many operations, one HTTP request:</h3>
    <pre>{ "query": "u1: user(id: 1) { id secret } u2: user(id: 2) { id secret } ..." }</pre>
    <p>With 5 req/min and 200 users: sequential = 40 minutes. Batched = 1 request.</p>
  </body></html>
`));

app.listen(PORT, HOST, () => console.log(`[web-labs] GraphQL Batching (hard) running at http://${HOST}:${PORT}`));
