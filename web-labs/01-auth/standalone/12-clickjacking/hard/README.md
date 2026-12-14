# Clickjacking — Hard (Unprotected Legacy Route)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Hard — the modern route is genuinely fixed; an old one was never migrated

## Real-World Context

A very common real-world drift: a security header gets applied via middleware to "the" account page, but large apps often have more than one route serving a similar purpose (an old mobile API version, a legacy template, a print view, an admin-impersonation path) — and header middleware applied per-route (rather than truly globally) reliably misses the ones nobody's touched in years.

## Objective

`/account` is properly protected now — confirm that first (a real browser will refuse to even render it in a frame). Find the other route that performs the same action without protection.

Flag: `FLAG{clickjacking_hard_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 9103
```
Visit `http://localhost:9103/simulate-victim-session`, then open `clickjack-poc.html` **in that same browser**.

## Tools to Use

- **Burp Suite / a spidering tool (e.g. `gobuster`, `ffuf`)** — real recon for this bug class involves discovering every route that might duplicate a protected page's functionality, not just testing the one you were told about. Try common legacy naming patterns: `-legacy`, `-old`, `-v1`, `/mobile/...`, `/api/v1/...`.
- **Browser DevTools console** — try framing `/account` directly first; you'll see a real, visible frame-ancestors/X-Frame-Options violation logged by the browser — useful for confirming the fix is genuine before moving on.

## Hints

1. Confirm `/account` really can't be framed — try it directly in the PoC and check the browser console for a blocked-framing error.
2. This app is described as supporting "an old mobile client that hasn't updated yet." That's a strong hint there's a second route doing the same thing.
3. Try `/account-legacy`.

## Curl Hints

```bash
# Confirm the fix is real:
curl -i http://localhost:9103/account | grep -i "x-frame\|content-security"

# Confirm the legacy route has nothing:
curl -i http://localhost:9103/account-legacy | grep -i "x-frame\|content-security"
# no output — unprotected

curl -b victim_cookies.txt -X POST http://localhost:9103/account/delete
```

## What's Actually Happening

```js
app.get('/account', frameProtection, (req, res) => { ... });      // ✅ protected
app.get('/account-legacy', (req, res) => { ... });                // 🚨 same action, no middleware
```
The header-setting middleware was correctly written and correctly applied — to one route. Real fix: apply frame-protection headers globally (`app.use(frameProtection)` before route definitions) rather than per-route, so newly added or long-forgotten routes are covered automatically instead of requiring someone to remember to wire each one in individually.
