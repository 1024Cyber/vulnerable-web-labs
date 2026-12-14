# User Enumeration — Medium

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Medium — messages are identical, but there's a timing side-channel

## Objective

The error message is now the same no matter what you submit. Find another way to confirm a valid username, then log in.

Flag: `FLAG{user_enum_medium_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8102
```
Visit: `http://localhost:8102/login`

## Tools to Use

- **Burp Suite** — Repeater's response-time indicator, or send a batch through Intruder and sort by response time.
- **curl** with `-w "%{time_total}\n"` — simple, reliable way to measure response time from the command line.

## Hints

1. The text response no longer tells you anything — don't bother comparing wording.
2. Not all rejected logins take the same amount of *time* to process, though.
3. Try timing a request with a username you know is fake vs. one you suspect might be real. Run each a few times to smooth out noise.
4. A ~40-60ms gap is a strong signal, not a fluke — run 3-5 requests per username to be sure.

## Curl Hints

```bash
# Repeat a few times each and compare:
curl -s -o /dev/null -w "%{time_total}\n" -X POST http://localhost:8102/login -d "username=admin&password=wrong"
curl -s -o /dev/null -w "%{time_total}\n" -X POST http://localhost:8102/login -d "username=doesnotexist&password=wrong"

curl -s -X POST http://localhost:8102/login -d "username=admin&password=W1nter-Is-Coming!"
```

## What's Actually Happening

```js
if (!user) {
  return res.status(401).send('Invalid username or password...');
}
const ok = expensiveHashCompare(password, user.password);
if (!ok) return res.status(401).send('Invalid username or password...');
```
The message is identical either way, but the expensive hash comparison only runs inside the `if (user)` branch — unknown usernames return instantly, valid ones incur ~150,000 rounds of PBKDF2 before rejecting. That gap is measurable and repeatable. Real-world fix: do equivalent work regardless of which branch you're in (e.g. hash a dummy value when the user doesn't exist, so both paths cost the same) — that's exactly what the hard tier of this lab does.
