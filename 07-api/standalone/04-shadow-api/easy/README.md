# Shadow / Legacy API — Easy

**Category:** 07-api
**Flag:** `FLAG{shadow_api_easy_ok}`

## Objective

The documented API requires login. There's also a debug endpoint
nobody documented and nobody removed.

## Run

```bash
./run.sh   # port 15301
```

## Curl

```bash
curl -s http://localhost:15301/api/debug/users
```

No login required at all.

## The Bug

```js
app.get('/api/debug/users', (req, res) => {   // 🚨 no auth middleware, no docs, no links to it anywhere
  res.json({ users });
});
```

Development/debug endpoints are routinely left mounted after launch —
this is OWASP API Security's "Improper Inventory Management"
category: the real attack surface of an API is whatever's actually
reachable, not what's in the docs.
