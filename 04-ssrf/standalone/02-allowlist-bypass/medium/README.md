# Allowlist Bypass — Medium

**Category:** 04-ssrf
**Stack:** Node.js / Express
**Difficulty:** Medium — hand-rolled URL parsing disagrees with the real HTTP client

## Real-World Context

A huge class of real SSRF/validation bugs comes down to exactly this:
two different pieces of code parse the "same" URL differently. Whatever
code validates the URL and whatever code actually fetches it need to
agree on what the host even IS — and the moment one of them is a
hand-rolled approximation instead of a spec-compliant parser, that
agreement can't be guaranteed. Also worth knowing for your own tooling:
native `fetch()` in Node actually **refuses** to build a request from a
URL with embedded credentials (`user:pass@host`) as a deliberate safety
measure — but plenty of real code still uses `http.request()`/`axios`/
older libraries that have no such restriction.

## Objective

PartnerSync now extracts the host itself before comparing it to the
allowlist, instead of just checking for substring presence. Find the
gap in how it extracts that host.

Flag: `FLAG{allowlist_bypass_medium_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 12102
```

Visit: `http://localhost:12102`

## Tools to Use

- **Burp Suite** (Repeater) — confirm the easy-tier trick is dead, then
  experiment with the URL's authority section
- **curl** — drive the exploit directly

## Hints

1. Confirm putting the trusted string in a query param no longer works
   — the app genuinely extracts *something* as "the host" now.
2. A URL's authority section can contain `user:pass@host:port` — not
   just `host:port`. What does `rawUrl.split('://')[1].split('/')[0].split(':')[0]`
   actually return if your URL has an `@` in that section?
3. Specifically: if you put the TRUSTED hostname first, followed by
   `:someNumber@`, followed by the REAL target — what does that naive
   extraction logic see as "the part before the first colon"?

## Curl Hints

```bash
curl -s -X POST http://localhost:12102/sync-data \
  --data-urlencode "url=http://partner-api.example.com:1@localhost:12102/internal/admin-panel"
```

## What's Actually Happening (read after solving)

```js
function extractHost(rawUrl) {
  return rawUrl.split('://')[1].split('/')[0].split(':')[0];
}
```

For `http://partner-api.example.com:1@localhost:12102/internal/admin-panel`,
this takes everything between `://` and the first `/` (that's
`partner-api.example.com:1@localhost:12102`), then splits on `:` and
takes the first piece — `partner-api.example.com`. It never noticed the
`@` at all, so it has no idea that `partner-api.example.com:1` is
actually *userinfo* (credentials), and the real host is `localhost`,
sitting right after the `@`. The actual HTTP client parses this
correctly and connects to `localhost` — using `partner-api.example.com`
as nothing more than a (nonexistent, ignored) Basic Auth username.

The fix: use the standard `URL` class's `.hostname` property for
*everything* — validation and the actual request both — never hand-roll
URL parsing. If two code paths need "the host," they should get it from
the exact same call.
