# Clickjacking — Easy (No Frame Protection)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Easy — zero frame protection of any kind

## Real-World Context

Clickjacking is one of the oldest client-side attack classes (coined by Hansen & Grossman in 2008) and remains a real, paid bug bounty category whenever a state-changing action (delete account, change email, transfer funds) lacks frame protection. The fix is simple and well known — which makes it a genuine finding whenever it's missing, but also means it's easy to mistakenly report on a page that's actually fine (see "fake clickjacking reports" — always confirm the header is truly absent AND the action is genuinely state-changing).

## Objective

Use the included clickjacking PoC to trick a "logged in" session into clicking the real Delete Account button while believing they're claiming a prize.

Flag: `FLAG{clickjacking_easy_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 9101
```
Visit `http://localhost:9101/simulate-victim-session` in a browser first (establishes a stand-in logged-in session), then open `clickjack-poc.html` **in that same browser** and click the visible "Claim Your Prize" button.

## Tools to Use

- **Burp Suite → Engagement Tools → Generate CSRF/Clickjacking PoC** — Burp can auto-generate a page like this one directly from a captured request.
- **Browser DevTools** — inspect the iframe's opacity and positioning to understand how the overlay is aligned.
- **curl** — for confirming the header (or lack of it) directly: `curl -i http://localhost:9101/account | grep -i frame`.

## Hints

1. Check the response headers on `/account` — is there an `X-Frame-Options` or `Content-Security-Policy: frame-ancestors` header anywhere?
2. If neither is present, any page on the internet can embed this one in an iframe.
3. Open `clickjack-poc.html` and view its source — notice the invisible iframe is positioned exactly over the visible decoy button.

## Curl Hints

```bash
curl -i http://localhost:9101/account | grep -i "x-frame\|content-security"
# no output at all — confirms no frame protection

# The click's real HTTP effect (what actually happens server-side
# when the framed button is clicked):
curl -b victim_cookies.txt -X POST http://localhost:9101/account/delete
```

## What's Actually Happening

No `X-Frame-Options` and no `Content-Security-Policy: frame-ancestors` directive means the browser has no instruction to refuse rendering this page inside a frame. Combined with a state-changing action reachable via a single click, this is a textbook clickjacking setup. Real fix: send `X-Frame-Options: DENY` (or `SAMEORIGIN` if legitimate same-site framing is needed) and/or `Content-Security-Policy: frame-ancestors 'none'` on every page that performs a sensitive action.
