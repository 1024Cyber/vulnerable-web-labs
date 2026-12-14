# API Rate Limit — Easy (No Limit on Expensive Endpoint)
**Port:** 10401 | **Stack:** Node.js

## Objective
Enumerate all 1000 products to find the one with the hidden flag. No rate limit stops you.
Flag: `FLAG{api_ratelimit_easy_ok}` (at product ID 43)

## Curl Hints
```bash
for i in $(seq 1 1000); do
  r=$(curl -s "http://localhost:10401/api/product/$i")
  echo "$r" | grep -q "FLAG" && echo "Found at $i: $r" && break
done
```
