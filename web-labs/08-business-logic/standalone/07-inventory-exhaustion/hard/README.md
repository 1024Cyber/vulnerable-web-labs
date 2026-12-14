# Inventory/Resource Exhaustion — Hard

**Category:** 08-business-logic
**Flag:** `FLAG{inventory_exhaustion_hard_ok}`

## Objective

The main reserve endpoint genuinely checks availability and expires
holds after 2 seconds now — hoarding it directly is closed. There's
also a waitlist.

## Run

```bash
./run.sh   # port 16603
```

## Curl

```bash
WID=$(curl -s -X POST http://localhost:16603/api/waitlist/join -H 'Content-Type: application/json' -d '{"quantity":100}' | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])")
curl -s -X POST http://localhost:16603/api/waitlist/$WID/convert
```

## The Bug

```js
entry.converted = true;
available -= entry.quantity;   // 🚨 no check that `available >= entry.quantity`
```

Letting anyone join a waitlist for any quantity is reasonable — a
waitlist entry doesn't hold real inventory yet. The conversion step is
where that quantity finally becomes a real reservation, and that's
exactly where the availability check needed to happen again. It never
does: the number recorded at signup time, however large, is trusted
completely at conversion time.
