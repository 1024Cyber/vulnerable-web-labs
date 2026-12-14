# SSRF via HTML-to-PDF Rendering — Hard

**Category:** 04-ssrf
**Stack:** Node.js / Express
**Difficulty:** Hard — resource loading is properly validated; navigation isn't

## Real-World Context

This is the deepest lesson in this category: "resource loading" and
"navigation" feel like the same kind of thing (both make the renderer
fetch a URL), but they're implemented as completely separate mechanisms
in both browsers and the HTML/CSS specs, and a filter built around "all
the ways a page loads resources" can be entirely correct about that and
still miss navigation entirely. `<meta http-equiv="refresh">` is real,
standard HTML, genuinely still supported by real rendering engines
(including specifically because some real PDF/screenshot tools want to
capture the page after it redirects to its real content) — and it's
rarely on anyone's "resource loading" checklist because, strictly
speaking, it isn't one.

## Objective

Both `<iframe>`/`<img>` tags and CSS `url()` references are now
properly validated against an internal-host blocklist, wherever they
appear. Find a way to make the renderer reach the internal service that
has nothing to do with resource loading at all.

Flag: `FLAG{html_render_ssrf_meta_refresh_hard_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 12503
```

Visit: `http://localhost:12503`

## Tools to Use

- **Burp Suite** (Repeater) — confirm the CSS trick now gets explicitly
  marked `"blocked": true` rather than silently failing
- **curl** — post the meta-refresh payload directly

## Hints

1. Confirm CSS `url()` is genuinely validated now — the response tells
   you explicitly when something was blocked.
2. Nothing you've tried so far "loads a resource" in the way a filter
   would expect — what if, instead, you made the whole page *navigate*
   somewhere else?
3. `<meta http-equiv="refresh" content="0;url=...">` is a real,
   standard way to make a page redirect itself — some renderers follow
   it to capture the destination page.

## Curl Hints

```bash
curl -s -X POST http://localhost:12503/generate-report \
  -H "Content-Type: text/html" \
  --data-binary '<meta http-equiv="refresh" content="0;url=http://localhost:19503/finance/q3-report">'
```

## What's Actually Happening (read after solving)

```js
const metaRefreshRegex = /<meta[^>]+http-equiv=["']refresh["'][^>]+content=["'][^;]+;\s*url=([^"']+)["']/i;
if (refreshMatch) {
  await fetchResource(refreshMatch[1], manifest);   // 🚨 no validateUrl() call at all
}
```

The developer who added CSS `url()` validation was thinking entirely
in terms of "resources the page loads to render itself" — images,
backgrounds, fonts. Navigation is conceptually a different thing (the
page goes somewhere else, rather than pulling something in), so it
never occurred to anyone to run the same check against it. This is the
real shape of most "complete" SSRF mitigations that turn out not to be:
not a missing case in an otherwise-exhaustive list, but a whole
*category* of fetch-triggering mechanism nobody was modeling at all.
It's exactly why network-level isolation of the rendering process is
the only mitigation that doesn't eventually run into this problem.
