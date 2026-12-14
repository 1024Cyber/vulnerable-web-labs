# Shadow / Legacy API — Medium

**Category:** 07-api
**Flag:** `FLAG{shadow_api_medium_ok}`

## Objective

The debug endpoint now needs a key. There's a leftover file sitting
right next to it.

## Run

```bash
./run.sh   # port 15302
```

## Curl

```bash
curl -s http://localhost:15302/internal-notes.txt
curl -s http://localhost:15302/api/debug/users -H "X-Debug-Key: debug123"
```

## The Bug

```js
if (req.headers['x-debug-key'] !== DEBUG_KEY) return res.status(403)...;   // 🚨 key is hardcoded...
// ...and documented in a plaintext file that was also never removed
```

"Add a key" isn't "secure it" when the key is static, never rotated,
and sitting in a `TODO` file served statically from the same app. Two
separate pieces of leftover carelessness compound into one working
exploit.
