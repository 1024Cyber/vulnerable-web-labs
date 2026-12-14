# OAuth Login CSRF — Easy (No State Parameter)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express (self-contained simulated OAuth provider + app in one server — no real Google account needed)
**Difficulty:** Easy — no CSRF protection on the OAuth callback at all

## Real-World Context

Matches a real disclosed report almost exactly: Mixmax (HackerOne #233379) — "Attacker can trick other into logging in as themselves." No state parameter meant anyone's captured callback URL could be replayed by anyone else's browser.

## Objective

Get a completely fresh session (that never called `/login/google` itself) logged in as `attacker@evil.com`, purely by visiting a crafted URL.

Flag: `FLAG{oauth_csrf_easy_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8801
```
Visit: `http://localhost:8801/login`

Use two separate `curl` cookie jars to simulate "attacker's browser" and "victim's browser" — that's the whole point of this bug, no special lab tooling needed.

## Tools to Use

- **Burp Suite** — two browser profiles (or Incognito + normal window) with separate cookie jars is the realistic equivalent of what's shown here in curl.
- **curl** with `-c`/`-b` — cleanest way to demonstrate two distinct sessions.

## Hints

1. Start the OAuth flow yourself (`/login/google?identity=attacker@evil.com`) and trace where it redirects — don't let your browser/curl automatically follow all the way, capture the final `/oauth/callback?code=...` URL.
2. That URL is a real, valid, one-time login link for "attacker@evil.com" — but nothing about it ties it to your specific browser.
3. Open a completely separate session (a new cookie jar) and visit that captured URL directly. What identity does it log that session in as?

## Curl Hints

```bash
# Trace the attacker's own flow, capture the final callback URL without visiting it as the attacker:
curl -s -i "http://localhost:8801/login/google?identity=attacker@evil.com" | grep -i location
# follow that Location manually one more hop to get the final /oauth/callback?code=... URL

# A totally separate session visits that URL:
curl -s -c victim_cookies.txt "http://localhost:8801/oauth/callback?code=<captured code>"
curl -s -b victim_cookies.txt http://localhost:8801/dashboard
```

## What's Actually Happening

```js
app.get('/oauth/callback', (req, res) => {
  const { code } = req.query; // 🚨 no state ever checked
  const identity = pendingCodes[code];
  ...
});
```
Nothing ties the callback request to the browser session that originally initiated the flow. Real fix: generate a random `state` value when starting the flow, store it tied to the current session (e.g. in a session cookie or server-side session store), and reject any callback whose `state` doesn't match what THAT session was given.
