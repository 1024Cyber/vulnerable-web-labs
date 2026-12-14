# Session Fixation — Medium

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Medium — ID *is* regenerated, but the old one still works

## Real-World Context

A very common "half-fix": a team hears "regenerate the session ID on login" and adds that, but forgets the second half — actually invalidating/destroying the old session record. Both IDs end up pointing at the same authenticated session. Gratipay's disclosed "session fixation at logout" report is a close cousin of this same class of mistake (old session survives when it shouldn't).

## Objective

The server does issue a new `sessionId` on login now. Prove the old, attacker-fixed one still works anyway.

Flag: `FLAG{session_fixation_medium_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8302
```
Visit: `http://localhost:8302/login`

## Tools to Use

- **Burp Suite** — watch the `Set-Cookie` header on the `/victim-logs-in` response; you'll see a genuinely different value. The interesting test is whether the *old* cookie from before that response still authenticates.
- **curl** — hold onto your original cookie value manually (don't let curl auto-update it) and test it after "login."

## Hints

1. Fix a session ID like you did in the easy tier, then trigger the victim login.
2. Note the new session ID the server hands back — that's expected, that's the "fix."
3. Don't use the new ID. Go back to `/dashboard` using the *original* ID you started with.

## Curl Hints

```bash
curl -s -b "sessionId=attacker-fixed-456" http://localhost:8302/login -o /dev/null
curl -s -b "sessionId=attacker-fixed-456" -X POST http://localhost:8302/victim-logs-in
# note: response mentions a NEW session ID — ignore it, keep using the original:
curl -s -b "sessionId=attacker-fixed-456" http://localhost:8302/dashboard
```

## What's Actually Happening

```js
const newSid = crypto.randomBytes(8).toString('hex');
oldSessionObj.user = VICTIM.username;
sessions[newSid] = oldSessionObj;   // 🚨 same object, new key — old key still resolves too
```
A new ID is generated, but the old session object is never deleted from the store — it's just given a second name. Real fix: create an entirely new session object and explicitly delete the old one (`delete sessions[oldSid]`), not just point a new ID at the same data.
