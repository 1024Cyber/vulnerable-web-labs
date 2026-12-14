# Open Redirect — Easy (Unvalidated `next` Parameter)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Easy — the redirect target is completely unchecked

## Real-World Context

One of the most consistently paid low-to-medium severity bug classes on every major bounty program — used heavily in phishing (a link to the real trusted domain that silently bounces to an attacker page) and as a building block in OAuth token-theft chains. Common parameter names to test in the wild: `url`, `next`, `redirect`, `redirect_uri`, `return`, `returnTo`, `continue`, `dest`.

## Objective

Get `/login` to redirect you to an entirely different server (an "external site" companion script is included) instead of anywhere within this app.

Flag: `FLAG{open_redirect_easy_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8901
```
In a second terminal, start the stand-in external site:
```bash
python3 external-site.py 9501
```
Visit: `http://localhost:8901/login`

## Tools to Use

- **Burp Suite Repeater** — capture the login POST, change the hidden `next` field, resend, check the `Location` response header.
- **curl** — `-i` shows you the `Location` header directly without needing to follow it.

## Hints

1. View the login form's source — there's a hidden `next` field defaulting to `/dashboard`.
2. What happens if you change that value to a fully-qualified URL pointing somewhere else entirely?

## Curl Hints

```bash
curl -i -X POST http://localhost:8901/login -d "username=jdoe&password=letmein&next=http://localhost:9501/"
# check the Location header — it's exactly what you sent
```

## What's Actually Happening

```js
return res.redirect(next || '/dashboard'); // 🚨 whatever the client sent, verbatim
```
Real fix: never redirect to a client-supplied absolute URL. Either restrict `next` to a strict allowlist of known-safe relative paths, or map an opaque short key to a small set of safe internal destinations instead of accepting a URL at all.
