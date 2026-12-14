# Workflow/State Machine Bypass — Medium

**Category:** 08-business-logic
**Flag:** `FLAG{workflow_bypass_medium_ok}`

## Objective

Shipping now checks the order's status. Check exactly what it checks.

## Run

```bash
./run.sh   # port 16302
```

## Curl

```bash
curl -s -X POST http://localhost:16302/api/orders/1/cancel
curl -s -X POST http://localhost:16302/api/orders/1/ship
```

## The Bug

```js
if (order.status === 'created') return res.status(400)...;   // 🚨 checks what it ISN'T, not what it IS
```

"Not created" and "paid" sound similar but aren't the same set of
states. A cancelled order is also "not created" — and ships just as
easily as a paid one.
