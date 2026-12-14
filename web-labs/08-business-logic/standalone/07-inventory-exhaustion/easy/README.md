# Inventory/Resource Exhaustion — Easy

**Category:** 08-business-logic
**Flag:** `FLAG{inventory_exhaustion_easy_ok}`

## Objective

There are 50 tickets. Reserve more than that in one request.

## Run

```bash
./run.sh   # port 16601
```

## Curl

```bash
curl -s -X POST http://localhost:16601/api/reserve -H 'Content-Type: application/json' -d '{"quantity":1000}'
```

## The Bug

```js
available -= quantity;   // 🚨 no check that quantity fits within `available` first
```

The requested quantity is never compared against what's actually left
— inventory just goes negative.
