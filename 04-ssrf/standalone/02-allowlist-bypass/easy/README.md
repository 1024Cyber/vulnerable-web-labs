# Allowlist Bypass — Easy

**Category:** 04-ssrf
**Stack:** Node.js / Express
**Difficulty:** Easy — substring presence check, not a real host check

## Objective

PartnerSync only allows syncing from `partner-api.example.com` — an
allowlist, not a blocklist (generally the stronger pattern, since it
fails closed). Reach the internal admin panel anyway.

Flag: `FLAG{allowlist_bypass_easy_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 12101
```

Visit: `http://localhost:12101`

## Real-World Context

An allowlist is the right instinct — "only permit known-good
destinations" beats "try to block known-bad ones." But it only works if
the check actually verifies the host, not just that the trusted string
shows up *somewhere* in the URL. This exact class of bug (substring
presence mistaken for host validation) shows up constantly in real
reports precisely because the fix "just check if the URL contains our
domain" feels obviously correct at a glance.

## Tools to Use

- **Burp Suite** (Repeater) — confirm an arbitrary URL is rejected,
  then see what happens when the trusted string is present but
  elsewhere in the URL
- **curl** — drive the exploit directly

## Hints

1. Confirm a plain internal URL is rejected outright.
2. The check is `url.includes('partner-api.example.com')` — not a host
   comparison. The trusted string just needs to appear in the URL text
   *somewhere*.
3. Put the real target in the host, and the trusted string anywhere
   else — a query parameter works fine.

## Curl Hints

```bash
curl -s -X POST http://localhost:12101/sync-data \
  --data-urlencode "url=http://localhost:12101/internal/admin-panel?ref=partner-api.example.com"
```

## What's Actually Happening (read after solving)

```js
function isAllowed(rawUrl) {
  return rawUrl.includes(TRUSTED_HOST);   // 🚨 presence, not identity
}
```

This never asks "is the trusted host the actual destination of this
request" — only "does this string appear in here somewhere." The fix is
the same principle as every blocklist bug in this suite, just inverted:
parse the URL properly and compare the actual `hostname` for exact
equality against the allowed value.
