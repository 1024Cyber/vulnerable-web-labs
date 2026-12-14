# Blind SSRF — Hard

**Category:** 04-ssrf
**Stack:** Node.js / Express
**Difficulty:** Hard — timing is genuinely normalized; the leak is a side effect, not the response itself

## Real-World Context

This is the real lesson of blind SSRF (and blind injection generally):
once the obvious channels (response content, response timing) are
properly closed, attackers look for *any other observable effect* of
the blind action — a counter, a log line, a cache entry, a changed
timestamp on an unrelated resource, a queue depth, a rate limit
counter. These side effects are everywhere in real systems and are
rarely designed with "could this leak information to an unrelated
feature" in mind.

## Objective

StatusPinger now takes a uniform, fixed amount of time to respond no
matter what happened — the medium tier's timing attack is dead. Find
another way to confirm you reached the internal admin service.

Flag: `FLAG{blind_ssrf_side_channel_hard_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 12203
```

Visit: `http://localhost:12203`

## Tools to Use

- **Burp Suite** — confirm response times are now flat across different
  targets; then go exploring the rest of the app for anything else
  observable
- **curl** — drive the probe and check the other endpoint

## Hints

1. Confirm timing really is normalized now — a closed port, the decoy,
   and anything else should all take about the same ~2 seconds.
2. This app almost certainly has some kind of internal operations/
   status page, even if it's not linked from the main UI — most real
   backends do, for their ops team's own monitoring.
3. Try `/ops/status-page`. Probe a candidate port, then check it.

## Curl Hints

```bash
# Baseline — check the counter before probing:
curl -s http://localhost:12203/ops/status-page

# Probe a candidate port (timing tells you nothing now):
curl -s -X POST http://localhost:12203/ping-service -d "host=localhost&port=19003"

# Check again — did the counter move?
curl -s http://localhost:12203/ops/status-page

curl -s http://localhost:12203/check-solve
```

## What's Actually Happening (read after solving)

```js
http.createServer((req, res) => {
  internalServiceHitCount++;          // 🚨 the real leak — nothing to do with timing
  setTimeout(() => res.end('...'), 1500);
})

app.get('/ops/status-page', (req, res) => {
  res.json({ internal_admin_service_hits: internalServiceHitCount });
});
```

The response-timing fix was genuinely correct and complete — it closed
exactly the channel it was meant to close. But it only ever addressed
*that one* channel. The internal service's own hit counter, surfaced on
a completely unrelated "legitimate" ops page, was never considered part
of the SSRF's attack surface at all, because nobody building that
status page was thinking about blind SSRF when they built it.

This is why defense-in-depth matters so much for SSRF specifically:
you can't enumerate every possible side channel an attacker might find
downstream of a blind request. The robust fix is still the same one
from every earlier lab in this category — restrict *which* hosts this
feature can reach in the first place, ideally at the network layer, not
just in application code.
