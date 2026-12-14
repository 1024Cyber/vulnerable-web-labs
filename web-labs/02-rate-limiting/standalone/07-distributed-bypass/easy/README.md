# Distributed Bypass — Easy (User-Agent Only)
**Port:** 10601 | **Stack:** Node.js

## Objective
Rate limit keys on `User-Agent` only. Rotate it on every request.
Flag: `FLAG{distributed_bypass_easy_ok}`

## Curl Hints
```bash
for i in $(seq 1 10); do
  curl -s -X POST http://localhost:10601/login -d "username=admin&password=S3cret!" \
    -H "User-Agent: Browser-$i" | grep -q FLAG && echo "HIT" && break
done
```
