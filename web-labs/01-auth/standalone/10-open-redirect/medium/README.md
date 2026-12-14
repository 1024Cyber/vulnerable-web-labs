# Open Redirect — Medium (Protocol-Relative Bypass)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Medium — "starts with /" isn't the same as "is relative"

## Real-World Context

An extremely common incomplete fix. Developers reach for `startsWith('/')` intending "only allow relative paths," without realizing `//host` is also a valid, browser-recognized way to specify a full absolute URL (protocol-relative — inherits whatever scheme, http or https, the current page used).

## Objective

A direct absolute URL (`http://...`) is rejected now. Get redirected off-app anyway.

Flag: `FLAG{open_redirect_medium_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8902
```
```bash
python3 external-site.py 9502
```
Visit: `http://localhost:8902/login`

## Tools to Use

- **Burp Suite Repeater** — try a few variations of the `next` value and watch the `Location` header each time.
- **curl** — `--data-urlencode` matters here since `//` needs to survive URL-encoding correctly in a form body.

## Hints

1. Confirm `next=http://localhost:9502/` gets rejected — you'll land on `/dashboard` instead.
2. The check is `next.startsWith('/')`. Is there a way to write an absolute, cross-origin URL that ALSO starts with a single `/` character?
3. Try two slashes instead of a full scheme.

## Curl Hints

```bash
curl -i -X POST http://localhost:8902/login \
  --data-urlencode "next=//localhost:9502/" \
  -d "username=jdoe&password=letmein"
# Location: //localhost:9502/  — a real browser treats this as absolute
```

## What's Actually Happening

```js
const target = (next && next.startsWith('/')) ? next : '/dashboard'; // 🚨 // also starts with /
```
Real fix: parse the value as a URL and explicitly check that it has no `protocol`/`host` component at all (truly relative), rather than pattern-matching on the raw string. In Node, `new URL(next, 'http://placeholder').host === 'placeholder'` is a more reliable relative-path check than `startsWith('/')`.
