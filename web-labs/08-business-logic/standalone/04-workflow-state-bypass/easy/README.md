# Workflow/State Machine Bypass — Easy

**Category:** 08-business-logic
**Flag:** `FLAG{workflow_bypass_easy_ok}`

## Objective

Orders go created → paid → shipped → delivered. Skip straight to
shipped.

## Run

```bash
./run.sh   # port 16301
```

## Curl

```bash
curl -s -X POST http://localhost:16301/api/orders/1/ship
```

## The Bug

```js
app.post('/api/orders/:id/ship', (req, res) => {
  order.status = 'shipped';   // 🚨 no check on the current status at all
});
```

The "ship" action doesn't care what state the order was in before —
an order that was never paid for ships exactly the same as one that
was.
