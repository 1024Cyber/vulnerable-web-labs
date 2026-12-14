# OTP Brute Force — Easy (No Rate Limit)
**Port:** 10101 | **Stack:** Node.js

## Real-World Context
MTN HackerOne #1060541 — 6-digit SMS OTP, no limit on verification attempts, brute-forceable.

## Objective
Login as `jdoe/letmein`, then brute-force the 6-digit OTP. Check server console for the issued code.
Flag: `FLAG{otp_bruteforce_easy_ok}`

## Tools
- **Burp Intruder** — Numbers payload 000000–999999 on the `otp` field

## Curl Hints
```bash
curl -X POST http://localhost:10101/login -d "username=jdoe&password=letmein"
# check server console for the OTP, then:
curl -X POST http://localhost:10101/verify-otp -d "username=jdoe&otp=<code>"
```
