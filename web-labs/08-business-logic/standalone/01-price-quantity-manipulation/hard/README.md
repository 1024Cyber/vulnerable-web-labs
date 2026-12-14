# Price/Quantity Manipulation — Hard

**Category:** 08-business-logic
**Flag:** `FLAG{price_manipulation_hard_ok}` (returned when total < $0.00)

## Objective

Quantity is genuinely validated now — positive numbers only. A newer
"apply store credit" feature has its own problem.

## Run

```bash
./run.sh   # port 16003
```

## Curl

```bash
curl -s -X POST http://localhost:16003/api/checkout \
  -H 'Content-Type: application/json' \
  -d '{"item":"widget","quantity":1,"storeCredit":1000}'
```

## The Bug

```js
const total = subtotal - credit;   // 🚨 no cap at subtotal — credit can exceed the order's own value
```

Store credit is a legitimate feature — up to the value of the order.
Nothing stops a credit amount larger than the subtotal, which pushes
the final charge below zero.
