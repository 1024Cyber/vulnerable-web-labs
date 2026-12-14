# Basic SSRF — Easy

**Category:** 04-ssrf
**Stack:** Node.js / Express
**Difficulty:** Easy — zero validation on the fetched URL

## Objective

WebhookPing lets you test a webhook URL before going live — it fetches
whatever URL you give it, server-side, and shows you the response.
There's an internal admin panel on this same app that isn't linked
anywhere and "isn't meant to be internet-accessible." Use the webhook
feature to reach it anyway.

Flag: `FLAG{basic_ssrf_easy_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 12001
```

Visit: `http://localhost:12001`

## Real-World Context

Webhook testers, "fetch avatar from URL," URL-preview/unfurling
features, PDF-from-URL generators — any feature whose entire job is
"make an HTTP request to a URL the user supplies" is one of the most
commonly reported real SSRF sources in bug bounty programs. The
vulnerability isn't exotic: it's the feature working exactly as
designed, against a target the developer didn't anticipate.

## Tools to Use

- **Burp Suite** (Repeater) — to submit candidate URLs and read the
  relayed response
- **curl** — to drive the whole exploit directly

## Hints

1. This app's own internal admin panel is reachable from the server
   itself (it's on the same host) — it just isn't linked from the
   public UI, and in a real deployment it would sit on a private
   network segment the outside world can't route to directly.
2. The webhook-test feature makes a server-side HTTP request to
   whatever URL you give it, and hands you back the response. The
   server doesn't care where that URL points.
3. Try pointing it at the server's own `/internal/...` path.

## Curl Hints

```bash
curl -s -X POST http://localhost:12001/webhook-test \
  --data-urlencode "url=http://localhost:12001/internal/admin-panel"
```

## What's Actually Happening (read after solving)

```js
app.post('/webhook-test', async (req, res) => {
  const { url } = req.body || {};
  const r = await fetch(url);        // 🚨 no validation on scheme, host, or IP
  const body = await r.text();
  res.json({ status: r.status, body: body.slice(0, 3000) });
});
```

The server happily fetches ANY URL, including ones pointing back at
itself or at other hosts on its private network that were never meant
to be reachable from the public internet. This is the foundational
SSRF bug — every other tier (and every other lab in this category) is
really just "what happens when someone tries to fix this the wrong
way."
