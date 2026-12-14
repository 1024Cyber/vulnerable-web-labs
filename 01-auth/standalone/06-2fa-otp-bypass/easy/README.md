# 2FA/OTP Bypass — Easy (Client-Trusted Verification State)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Easy — the "you passed 2FA" flag is trusted from the client

## Real-World Context

Matches a real $10K bug bounty (OliveX, 2025): the backend trusted that "if you're here, you must've done what you were supposed to before" and never actually recorded that OTP verification succeeded. It also matches several other reports where a JSON response/request field determines access and can simply be edited in Burp.

## Objective

Reach the dashboard without ever submitting a correct OTP.

Flag: `FLAG{otp_bypass_easy_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8501
```
Visit: `http://localhost:8501/login` (jdoe / letmein)

## Tools to Use

- **Burp Suite** — Proxy through the full flow once normally, then look at what `/complete-login` actually receives. Repeater is enough to test sending it directly with a forged value.
- **curl** — fastest way to prove this one; you don't even need to interact with the OTP form at all.

## Hints

1. Walk through the flow once: login → OTP page → verify (get it wrong on purpose) → notice there's a "Continue" button even on a failed verification.
2. Look at what that "Continue" button's form actually submits.
3. What if you sent that final request directly, without ever going through `/verify-otp` at all?

## Curl Hints

```bash
# You don't even need to log in first — this endpoint doesn't check anything else:
curl -X POST http://localhost:8501/complete-login -d "username=jdoe&otpVerified=true"
```

## What's Actually Happening

```js
app.post('/complete-login', (req, res) => {
  const { username, otpVerified } = req.body || {};
  if (otpVerified === 'true' || otpVerified === true) { /* grant access */ }
});
```
`/verify-otp` does check the code for real — but its result is just a message shown to the user, never written to any session or server-side record. The step that actually grants access reads a value the client sent about its own past behavior, which the client can simply lie about. Real fix: record verification success server-side (in the session), and have `/complete-login` check that server-side record — never a client-supplied claim about what already happened.
