# Password Reset Exhaustion — Hard (Resend Resets Counter)
**Port:** 10203 | **Stack:** Node.js

## Objective
Both request (3/hr) AND verification (10/token) are rate-limited. But each resend issues a fresh token and resets the verification counter. Chain resends to get 30 guesses/hour against a 4-digit code.
Flag: `FLAG{reset_exhaustion_hard_ok}`

## Attack Pattern
1. `/forgot` → get token, 10 guesses
2. Exhaust 10 guesses (wrong)
3. `/forgot` again → fresh token, 10 more guesses
4. Repeat up to 3 times per hour. 4-digit space = 10,000 worst case ≈ 14 hours.

## Curl Hints
```bash
curl -X POST http://localhost:10203/forgot -d "email=admin@lab.local"
# guess 10 times
curl -X POST http://localhost:10203/forgot -d "email=admin@lab.local"  # resend, fresh token
# repeat
```
