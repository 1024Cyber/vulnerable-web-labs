# Brute Force / No Rate Limit — Hard

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Hard — the header bypass is fixed; the bug is a race condition

## Real-World Context

This mirrors PortSwigger Web Security Academy's own "Bypassing rate limits via race conditions" lab, and matches multiple real disclosed reports (a Documenso free-tier bypass, and several "race condition in login allows lockout bypass" HackerOne/Medium writeups) where the rate limiter checks the attempt count, then updates it — and enough requests sent at once all sneak through the gap between those two steps.

## Objective

`X-Forwarded-For` spoofing no longer works here — confirmed fixed, real IP is used. The rate limit (5 attempts) is otherwise correctly enforced one request at a time. Find a way to defeat it anyway, then brute-force `jdoe`'s password.

Flag: `FLAG{bruteforce_hard_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8203
```
Visit: `http://localhost:8203/login`

**Note:** each fresh server start resets the in-memory attempt counter. If you lock yourself out testing sequentially, restart the server (`./run.sh` again) before attempting the race.

## Tools to Use

- **Burp Suite Repeater — "Send group in parallel" / single-packet attack** — this is the intended tool. Duplicate the login request 15-20 times in a tab group, set the `password` field to a different wordlist entry per tab, and fire them all at once.
- **Burp Turbo Intruder** (extension) — built specifically for this kind of race-condition testing; has example scripts for exactly this attack pattern.
- Plain sequential `curl` loops or `xargs -P` **will not reliably work** for this one — process-spawn overhead means requests don't actually land close enough together. You need genuinely simultaneous requests (a single script firing them all at once, or Burp's parallel-send feature).

## Hints

1. Confirm the header trick from the medium tier no longer works here.
2. The rate limiter isn't checking anything wrong — it's checking at the wrong *time*. What if several requests arrive before any of them have "counted" yet?
3. Real servers often do an async step (writing to a database, logging) between checking a limit and recording that the check happened. That gap is a window.
4. Fire many login attempts at once, not one after another. If they all land within the same short window, they may all see the counter before any of them increment it.

## Curl Hints

Sequential curl won't reliably trigger this — but here's the shape of what you're going for (a true parallel burst), for reference:
```bash
# Illustrative only — real exploitation is more reliable via Burp's
# "send group in parallel" than shell-spawned curl processes:
for pw in $(cat wordlist.txt); do
  curl -s -X POST http://localhost:8203/login -d "username=jdoe&password=$pw" &
done
wait
```

## What's Actually Happening

```js
const current = attempts[ip] || 0;
if (current >= MAX_ATTEMPTS) return res.status(429)...;

await new Promise((resolve) => setTimeout(resolve, 300)); // simulated DB write
attempts[ip] = current + 1;
```
The check (`current >= MAX_ATTEMPTS`) and the update (`attempts[ip] = current + 1`) are two separate steps with an async gap between them. If multiple requests arrive while that gap is open, every one of them reads the same pre-increment `current` value and passes the check — the counter update from any one of them doesn't land in time to block the others. This is a textbook TOCTOU (time-of-check to time-of-use) race condition. Real fix: make the check-and-increment a single atomic operation (e.g. an atomic database increment with a constraint, or a mutex/lock around the whole critical section) instead of two separate steps.
