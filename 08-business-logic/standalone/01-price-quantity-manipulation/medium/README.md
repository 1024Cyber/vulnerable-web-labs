# Price/Quantity Manipulation — Medium

**Category:** 08-business-logic
**Flag:** `FLAG{price_manipulation_medium_ok}` (returned when total < $0.00)

## Objective

Price comes from the server's own catalog now. Quantity is still
whatever the client says.

## Run

```bash
./run.sh   # port 16002
```

## Curl

```bash
curl -s -X POST http://localhost:16002/api/checkout \
  -H 'Content-Type: application/json' \
  -d '{"item":"widget","quantity":-5}'
```

## The Bug

```js
if (!Number.isFinite(qty)) return res.status(400)...;   // 🚨 checks it's a number, not that it's positive
const total = unitPrice * qty;
```

A negative quantity times a real, correct price still produces a
negative total — "buying" -5 widgets credits the account instead of
charging it.
