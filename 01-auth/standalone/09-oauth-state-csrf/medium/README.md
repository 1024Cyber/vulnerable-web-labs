# OAuth Login CSRF — Medium (State Not Session-Bound)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Medium — state exists and is checked, but not against the right thing

## Real-World Context

A very common "looks fixed, isn't" pattern. HackTricks' OAuth-to-account-takeover writeup notes explicitly: "even if there is a state parameter, the application might not do any validation of the parameter" in the way that actually matters — checking existence isn't the same as checking it belongs to the session using it.

## Objective

Same goal as the easy tier — get a fresh session logged in as `attacker@evil.com` without it ever starting its own login flow. This time there's a `state` parameter in play; you'll need to understand what it's actually validating (and what it isn't) to get past it.

Flag: `FLAG{oauth_csrf_medium_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8802
```
Visit: `http://localhost:8802/login`

## Tools to Use

- **Burp Suite** — two browser profiles again; watch that a `state` value now appears throughout the flow and gets checked, but notice what session it's (or isn't) tied to.
- **curl** with `-c`/`-b` — same two-cookie-jar methodology as the easy tier.

## Hints

1. Confirm `state` is genuinely required now — try the easy tier's trick (a callback with no `state` at all). It should fail.
2. Trace the attacker's own flow again, capturing the full callback URL including its `state` value this time.
3. Give that complete URL — code AND state together — to a separate session. Does having "a valid state" matter, or does it need to be valid *for that specific session*?

## Curl Hints

```bash
curl -s -i "http://localhost:8802/login/google?identity=attacker@evil.com" | grep -i location
# follow one more hop to get the full /oauth/callback?code=...&state=... URL

curl -s -c victim_cookies.txt "http://localhost:8802/oauth/callback?code=<code>&state=<state>"
curl -s -b victim_cookies.txt http://localhost:8802/dashboard
```

## What's Actually Happening

```js
const issuedStates = new Set(); // 🚨 global — not per session
...
if (!state || !issuedStates.has(state)) { /* reject */ }
```
The check only confirms "did we issue this state at some point, to anyone" — not "did we issue this state to the session making this exact request." Real fix: store the expected state value in the requesting browser's own session (or a signed cookie set at the start of the flow), and compare the callback's `state` against THAT session's specific expected value — not a shared pool.
