# Allowlist Bypass — Hard

**Category:** 04-ssrf
**Stack:** Node.js / Express
**Difficulty:** Hard — the validation is genuinely correct; the bug is somewhere else entirely

## Real-World Context

This is one of the most important lessons in SSRF defense, and one of
the most commonly missed in practice: validating the URL you were
*given* says nothing about where the request actually *ends up*, if
your HTTP client follows redirects (which, by default, almost all of
them do). A trusted partner's own completely legitimate
"forward"/"callback relay"/click-tracking feature becomes your
bypass — you never needed to find a flaw in the validation at all.

## One-time setup

This tier needs `partner-api.example.com` to actually resolve
somewhere for the "trusted partner" to be reachable at all. Add this
line to `/etc/hosts` (one time):

```
127.0.0.1 partner-api.example.com
```

## Objective

PartnerSync's allowlist check is now solid: real URL parsing, exact
hostname comparison, no tricks. Reach the internal admin panel anyway —
*without* finding a flaw in that check.

Flag: `FLAG{allowlist_redirect_bypass_hard_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 12103
```

Visit: `http://localhost:12103`

## Tools to Use

- **Burp Suite** (Repeater) — watch the response headers on a request
  to the partner's redirect feature; notice this app relays the
  *final* response, not the redirect itself
- **curl** — drive the exploit directly

## Hints

1. Confirm both earlier tiers' tricks are dead — the allowlist check
   itself is no longer the weak point.
2. The trusted partner's API isn't just a static endpoint — explore
   what else it exposes. Real partner/webhook APIs often have a
   "forward this request on" or "redirect to" feature of their own.
3. Your submitted URL passes validation because it genuinely IS the
   trusted host. What happens after that request gets a 3xx response
   is a completely separate question the validator never asked.

## Curl Hints

```bash
curl -s -X POST http://localhost:12103/sync-data \
  --data-urlencode "url=http://partner-api.example.com:12103/legit-partner-redirect-demo?dest=http://localhost:12103/internal/admin-panel"
```

Check the `redirected` and `final_url` fields in the response — they
show exactly where the request actually ended up.

## What's Actually Happening (read after solving)

```js
if (!isAllowed(url)) { ... }         // ✅ genuinely solid check
const r = await fetch(url);          // 🚨 but follows redirects by default,
                                      //    and nothing re-validates where they lead
```

`fetch()`'s default `redirect: 'follow'` behavior transparently chases
a 3xx response to wherever its `Location` header points — including
somewhere the allowlist would have rejected outright if it had been
asked. The URL you submitted was completely legitimate; the request
that actually happened wasn't.

The fix has to work at the right layer: either set `redirect: 'manual'`
and re-validate every hop yourself before following it (re-running the
exact same allowlist check against each `Location` header), or accept
that any "trusted" host which itself has an open-redirect-shaped
feature isn't fully trustworthy as an SSRF allowlist entry — which is
exactly why serious SSRF defenses increasingly favor **network-level**
controls (egress firewall rules, a dedicated non-routable proxy for
outbound fetches) over purely application-level URL validation, no
matter how carefully that validation is written.
