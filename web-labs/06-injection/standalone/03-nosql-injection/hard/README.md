# NoSQL Injection — Hard

**Category:** 06-injection
**Flag:** `FLAG{nosql_injection_hard_ok}`

## Objective

Both fields genuinely must be strings now — object-operator injection
is closed everywhere. A "fuzzy password hint" feature still has a
problem: what it does WITH that string.

## Run

```bash
./run.sh   # port 14203
```

## Curl

```bash
curl -s -X POST http://localhost:14203/api/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":".*"}'
```

## The Bug

```js
matches = new RegExp(password).test(user.password);   // 🚨 password is a REGEX PATTERN, not a value to compare
```

`.*` matches any string. Requiring the password field to be a plain
string closed the object-injection trick — but the string is then
compiled into a regular expression and tested against the real
password, so any valid regex metacharacter is still live. This also
opens a blind, character-by-character extraction path: anchor a
pattern like `^F` and the login result tells you whether the real
password starts with `F`, exactly like the SQL blind-injection labs —
the oracle just lives in a different engine.
