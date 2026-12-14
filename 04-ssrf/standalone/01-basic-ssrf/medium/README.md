# Basic SSRF — Medium

**Category:** 04-ssrf
**Stack:** Node.js / Express
**Difficulty:** Medium — a substring blocklist on the raw URL text

## Real-World Context

A huge fraction of real "SSRF blocklist bypass" reports boil down to
exactly this: the filter never actually parses the URL — it just checks
whether the raw text contains a couple of known-bad words. IPv4
addresses have several valid alternate textual forms your browser and
every standard HTTP client already understand: plain decimal
(`2130706433`), octal (`0177.0.0.1`), and hex (`0x7f.0.0.1`) all mean
exactly `127.0.0.1`. None of them contain the substring `"127.0.0.1"`.

## Objective

WebhookPing now rejects any URL whose text contains `localhost`,
`127.0.0.1`, or `0.0.0.0`. Reach the internal admin panel anyway.

Flag: `FLAG{basic_ssrf_medium_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 12002
```

Visit: `http://localhost:12002`

## Tools to Use

- **Burp Suite** (Repeater) — iterate quickly on different IP encodings
- **curl** / **python3** — `python3 -c "print(int('127.0.0.1'.split('.')[0])<<24 | ...)"` or just know
  the decimal form of `127.0.0.1` is `2130706433`

## Hints

1. Confirm `localhost` and `127.0.0.1` (and `0.0.0.0`) in the URL get
   rejected outright — even as a substring anywhere in the URL.
2. An IPv4 address is really just a 32-bit number. The dotted-decimal
   notation (`a.b.c.d`) is one convenient way to write it — not the
   only one.
3. `http://2130706433/` is a completely valid URL that every standard
   HTTP client (curl, browsers, Node's fetch) resolves to `127.0.0.1` —
   and the string `2130706433` doesn't match anything on this blocklist.

## Curl Hints

```bash
# Confirm this is blocked:
curl -s -X POST http://localhost:12002/webhook-test \
  --data-urlencode "url=http://127.0.0.1:12002/internal/admin-panel"

# Bypass with the decimal form of 127.0.0.1:
curl -s -X POST http://localhost:12002/webhook-test \
  --data-urlencode "url=http://2130706433:12002/internal/admin-panel"
```

## What's Actually Happening (read after solving)

```js
function looksBlocked(rawUrl) {
  const u = rawUrl.toLowerCase();
  return u.includes('localhost') || u.includes('127.0.0.1') || u.includes('0.0.0.0');
}
```

This never parses the URL at all — it's pure substring matching on raw
text. Interestingly, if this code had instead used `new URL(url).hostname`
and checked *that*, the decimal/octal/hex bypass above would already be
defeated for free — the WHATWG `URL` parser normalizes all of those
forms to the canonical dotted-decimal address during parsing. The real
lesson here isn't "IP encoding defeats validation" in the abstract —
it's that validating anything about a URL requires actually parsing it
as a URL first, not pattern-matching on its raw text.
