# Shadow / Legacy API — Hard

**Category:** 07-api
**Flag:** `FLAG{shadow_api_hard_ok}`

## Objective

The obvious debug path is gone. This shadow surface isn't guessable at
all — you need to find documentation that was never cleaned up.

## Run

```bash
./run.sh   # port 15303
```

## Curl

```bash
curl -s http://localhost:15303/openapi-v0.json
curl -s http://localhost:15303/api/internal/v0/users/1
```

## The Bug

```js
app.get('/openapi-v0.json', (req, res) => { res.json(OPENAPI_V0_SPEC); });   // 🚨 leftover docs, reveal the path
app.get('/api/internal/v0/users/:id', (req, res) => { ... });                 // 🚨 no auth at all
```

A pre-launch "v0" API, never meant to survive past internal testing,
is still mounted with zero authentication — and its only trace
anywhere is an OpenAPI spec file served from a conventional
documentation path that was never taken down. Real-world API recon
checks exactly these kinds of well-known paths (`/openapi.json`,
`/swagger.json`, `/.well-known/`) for precisely this reason.
