# SSRF via HTML-to-PDF Rendering — Medium

**Category:** 04-ssrf
**Stack:** Node.js / Express
**Difficulty:** Medium — the obvious tags are stripped; CSS isn't

## Real-World Context

A huge fraction of real "we sanitize HTML before rendering" implementations
build a list of dangerous *tags* — `<iframe>`, `<img>`, `<object>`,
`<embed>`, `<script>` — and stop there. But a page's resources aren't
only loaded through tags. CSS `url()` — in `background-image`, `border-image`,
`@font-face`, `list-style-image`, and others — is resolved by a renderer
exactly the same way a tag's `src` attribute is, and it's trivially
easy to forget when you're thinking in terms of "dangerous tags" rather
than "anything that causes a fetch."

## Objective

`<iframe>` and `<img>` are now stripped from submitted HTML before
rendering. Reach the internal finance service a different way.

Flag: `FLAG{html_render_ssrf_css_url_medium_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 12502
```

Visit: `http://localhost:12502`

## Tools to Use

- **Burp Suite** (Repeater) — confirm the easy-tier payload is now
  stripped (empty resource manifest), then try CSS instead
- **curl** — `--data-binary` to post the HTML+CSS payload

## Hints

1. Confirm the iframe trick now produces an empty manifest.
2. The renderer still has to process `<style>` blocks to draw the page
   correctly — it can't just strip all CSS.
3. `background-image: url(...)` loads an external resource exactly
   like an `<img src="...">` would, and isn't a tag the filter is
   looking for at all.

## Curl Hints

```bash
curl -s -X POST http://localhost:12502/generate-report \
  -H "Content-Type: text/html" \
  --data-binary '<style>.banner { background-image: url("http://localhost:19502/finance/q3-report"); }</style><div class="banner">Report</div>'
```

## What's Actually Happening (read after solving)

```js
function stripDangerousTags(html) {
  return html.replace(/<iframe.../gi, '').replace(/<img.../gi, '');  // ✅ handles these two
}
const cssUrlRegex = /url\(["']?([^"')]+)["']?\)/g;   // 🚨 never filtered at all
```

Thinking in terms of a tag blocklist will always miss this, because CSS
resource loading has nothing to do with HTML tags. The robust fix
operates at the level of "what network requests is the rendering engine
about to make," regardless of what triggered them — most real headless-
browser-based renderers can be configured to intercept and block all
outbound requests except to an explicit allowlist, which is the only
approach that doesn't require anticipating every possible HTML/CSS
resource-loading mechanism (there are more of them than most people
expect — see the hard tier).
