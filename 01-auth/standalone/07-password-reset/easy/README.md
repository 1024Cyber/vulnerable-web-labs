# Password Reset — Easy (Predictable Token)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Easy — token has no randomness at all

## Real-World Context

Predictable password reset tokens are a long-standing, still-current bug class — anytime a token is derived from something guessable (username, timestamp, sequential ID) instead of a real CSPRNG, an attacker can compute valid tokens without ever intercepting an email.

## Objective

Reset `admin`'s password without ever seeing (or needing) the actual reset email.

Flag: `FLAG{password_reset_easy_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8601
```
Visit: `http://localhost:8601/forgot-password`

## Tools to Use

- **curl** / **Python** — this one is purely computational, no interception needed.
- **Burp Suite** — trigger a reset for a throwaway/known account first and compare the token you receive against what you'd compute, to confirm the pattern before attacking `admin` blind.

## Hints

1. Trigger a password reset for `jdoe` first and check the server console for the token you'd have received by email.
2. Does that token look random, or does it look like it could be derived from something you already know?
3. If you can reproduce `jdoe`'s token from public information, you can compute `admin`'s the same way — without ever triggering a reset for `admin` at all.

## Curl Hints

```bash
python3 -c "import hashlib; print(hashlib.md5('admin'.encode()).hexdigest())"

curl -X POST http://localhost:8601/reset-password \
  -d "username=admin&token=<computed token>&newPassword=hacked123"
```

## What's Actually Happening

```js
function generateToken(username) {
  return crypto.createHash('md5').update(username).digest('hex'); // 🚨 no secret, no randomness
}
```
Real fix: generate tokens from a cryptographically secure random source (`crypto.randomBytes`), long enough to resist brute force, with no derivable relationship to the username or any other guessable input.
