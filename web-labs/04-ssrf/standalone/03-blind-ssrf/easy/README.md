# Blind SSRF — Easy

**Category:** 04-ssrf
**Stack:** Node.js / Express
**Difficulty:** Easy — a direct true/false oracle

## Objective

StatusPinger tries to open a TCP connection to any host:port you give
it and tells you whether it succeeded — nothing else. There's an
internal admin service running on this machine, on an unusual port,
not linked or documented anywhere. Find it by port-scanning through
this feature.

Flag: `FLAG{blind_ssrf_port_scan_easy_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 12201
```

Visit: `http://localhost:12201`

## Real-World Context

"Check if this URL/host is reachable" is an extremely common, low-risk-
*looking* feature — link checkers, uptime monitors, webhook validators.
The developer's reasoning is usually "we're not even returning any
data, so what's the harm?" The harm is that a true/false oracle is
still an oracle: it lets an outside attacker enumerate your internal
network, port by port, entirely from the public internet.

## Tools to Use

- **Burp Suite** (Intruder) — perfect fit for sweeping a port range and
  watching which responses come back `true`
- **curl** / a short bash loop — just as effective here

## Hints

1. Confirm the oracle actually distinguishes reachable vs. not — try an
   obviously closed port (e.g. `19099`) vs. the app's own port.
2. The internal admin service is listening on `127.0.0.1` on some port
   near `19000`. Sweep a small range around there.
3. Once you've found it, `/check-solve` will tell you.

## Curl Hints

```bash
# Simple sweep:
for p in $(seq 19000 19010); do
  r=$(curl -s -X POST http://localhost:12201/ping-service -d "host=localhost&port=$p")
  echo "$p -> $r"
done

curl -s http://localhost:12201/check-solve
```

## What's Actually Happening (read after solving)

```js
const socket = net.createConnection({ host, port: p, timeout: 800 });
socket.on('connect', () => finish(true));   // 🚨 tells you directly
```

No restriction on the target at all, and the result is reported
straight back to you. The fix isn't just "don't return the response
body" (this app already doesn't) — it's restricting *which* hosts and
ports this feature is even allowed to attempt in the first place,
exactly like the blocklist/allowlist labs earlier in this category. A
true/false result is still enough information to be dangerous.
