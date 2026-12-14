# Coupon/Discount Abuse — Medium

**Category:** 08-business-logic
**Flag:** `FLAG{coupon_abuse_medium_ok}` (returned once the cart total drops under $50)

## Objective

Reusing `WELCOME10` is blocked now. Try a different case.

## Run

```bash
./run.sh   # port 16102
```

## Curl

```bash
curl -s -X POST http://localhost:16102/api/apply-coupon -H 'Content-Type: application/json' -d '{"code":"WELCOME10"}'
curl -s -X POST http://localhost:16102/api/apply-coupon -H 'Content-Type: application/json' -d '{"code":"welcome10"}'
curl -s -X POST http://localhost:16102/api/apply-coupon -H 'Content-Type: application/json' -d '{"code":"WelCome10"}'
```

## The Bug

```js
if (usedCodes.has(code)) return res.status(400)...;   // 🚨 tracks the RAW submitted string
usedCodes.add(code);
```

The coupon itself is matched case-insensitively (`code.toUpperCase()
!== COUPON_CODE`), but the "already used" tracking stores exactly
what was submitted. `WELCOME10`, `welcome10`, and `WelCome10` are the
same coupon to the business — and three different entries to this Set.
