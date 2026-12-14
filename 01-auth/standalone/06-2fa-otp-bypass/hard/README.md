# 2FA/OTP Bypass — Hard (Code Not Bound To User)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Hard — the earlier bugs are fixed; this one is about identity binding, not brute force

## Real-World Context

This mirrors a heavily-upvoted (959 upvotes) real disclosed report describing exactly this bug class in a major app's OTP login flow: a valid code could be used to log in as a user other than the one it was issued to, because the server checked "is this code valid?" without also checking "...and was it issued to the specific account being logged into?"

## Objective

This is a passwordless "login with code" flow. Known usernames: `jdoe`, `admin`. You can request a code for `jdoe` (your own account) freely. Use that legitimately-obtained code to authenticate as `admin` instead.

Flag: `FLAG{otp_bypass_hard_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8503
```
Visit: `http://localhost:8503/login`

## Tools to Use

- **Burp Suite Repeater** — request a code for `jdoe`, check the server console (or your own "device") for the value, then edit the verify request's `username` field before sending.
- **curl** — the whole chain is two simple POST requests.

## Hints

1. Request a code for `jdoe` — that's your own account, so you legitimately get to see/know this code.
2. Verify normally first (username=jdoe, code=<yours>) to confirm the expected flow works.
3. Now request a fresh code for `jdoe` again, but this time submit it to `/verify-login-code` with `username=admin` instead of `jdoe`. What does the server actually check?

## Curl Hints

```bash
curl -X POST http://localhost:8503/request-login-code -d "username=jdoe"
# check server console (or tail -f its log) for the code it "sent" you

curl -X POST http://localhost:8503/verify-login-code -d "username=admin&code=<the code you just got for jdoe>"
```

## What's Actually Happening

```js
app.post('/verify-login-code', (req, res) => {
  const { username, code } = req.body || {};
  const issuedTo = pendingCodes[code];
  if (!issuedTo) return res.status(401).send('Invalid or expired code.');
  // 🚨 never checks: if (issuedTo !== username) reject
  ...
});
```
The code is checked for validity in general, but the endpoint never confirms it was actually issued to the username it's now being used to authenticate as. Once you have any currently-valid code — even one legitimately issued to your own low-privilege account — you can pair it with any username you want. Real fix: the verify step must check both "is this code valid" AND "was this code specifically issued to the username in this request" before granting access.
