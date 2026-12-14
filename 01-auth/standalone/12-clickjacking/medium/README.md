# Clickjacking — Medium (Frame Buster Bypass)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Medium — a JavaScript defense, defeated by disabling JavaScript

## Real-World Context

Matches a real published writeup from February 2026 almost exactly — an attacker used `sandbox="allow-forms"` to neutralize a page's frame-busting script while still being able to submit its email-change form via a clickjacking overlay. This is also the exact scenario PortSwigger's Web Security Academy built a dedicated lab around.

## Objective

The page now includes a client-side frame-buster script. Get the click through anyway.

Flag: `FLAG{clickjacking_medium_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 9102
```
Visit `http://localhost:9102/simulate-victim-session`, then open `clickjack-poc.html` **in that same browser**.

## Tools to Use

- **Browser DevTools** — open the iframe's console (right-click inside the framed area → Inspect) and confirm no script output/errors from the framed page appear at all — proof the buster script never executed.
- **Burp Suite** — same PoC-generation tooling as the easy tier; the key addition here is the `sandbox` attribute.

## Hints

1. View source on `/account` — there's a `<script>` block that checks `if (top !== self)` and tries to bust out of framing.
2. That script only works if it actually runs. Is there a way for the FRAMING page to control whether the framed page's JavaScript executes at all?
3. Look up the HTML5 `sandbox` attribute for `<iframe>`. What happens if you don't include `allow-scripts`, but you DO include `allow-forms`?

## Curl Hints

```bash
# Confirm there's still no header-based protection:
curl -i http://localhost:9102/account | grep -i "x-frame\|content-security"

# Confirm the frame-buster script is present in the source:
curl http://localhost:9102/account | grep -A1 "frame buster"

# The click's real HTTP effect once the buster is neutralized:
curl -b victim_cookies.txt -X POST http://localhost:9102/account/delete
```

## What's Actually Happening

```html
<iframe sandbox="allow-forms" src="http://localhost:9102/account"></iframe>
```
A sandboxed iframe without `allow-scripts` disables ALL JavaScript inside the framed document — including any defensive script the page relies on to detect and escape framing. `allow-forms` is still enough to let a real click submit the page's form. The busting script's logic is never even reached. Real fix: never rely on client-side JavaScript as your only framing defense — use the `X-Frame-Options` and `Content-Security-Policy: frame-ancestors` HTTP headers instead, since those are enforced by the browser itself before the page (or any framing trick) gets a say.
