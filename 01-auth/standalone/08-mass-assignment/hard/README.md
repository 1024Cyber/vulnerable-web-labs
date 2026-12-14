# Mass Assignment — Hard (HTTP Parameter Pollution)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express (form-urlencoded)
**Difficulty:** Hard — role is properly allowlisted and validated; the parser disagrees with itself

## Real-World Context

This is HTTP Parameter Pollution (HPP) applied to mass assignment: different layers of a stack (or, as here, different pieces of code written at different times) can each pick a different value when a parameter name is repeated. One well-documented real-world root cause is exactly this lab's setup — a validation check and the actual object-construction code independently deciding which occurrence of a duplicate parameter "wins," and disagreeing.

## Objective

Both earlier bugs are genuinely fixed: `role` is validated against an allowlist (`user`/`guest` only), and the `isAdmin` field from the medium tier no longer exists in this app at all. Find a way to become admin anyway by sending the `role` parameter more than once in the same request.

Flag: `FLAG{mass_assignment_hard_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8703
```
Visit: `http://localhost:8703/signup`

## Tools to Use

- **Burp Suite Repeater** — send the signup request with `role` included twice in the body, in different orders, and compare results.
- **curl** — form-urlencoded bodies make duplicate parameters trivial to send: just repeat `role=...` twice in the `-d` string.

## Hints

1. Confirm `role=admin` alone is rejected outright by validation.
2. Confirm `isAdmin` no longer does anything — that field is genuinely gone from this version.
3. What happens if the SAME parameter name appears twice in one request body? Which value does validation check — and is it necessarily the same one that gets saved?
4. Try sending an allowed value first, then the real payload second: `role=user&role=admin`.

## Curl Hints

```bash
# Single admin role — rejected:
curl -X POST http://localhost:8703/api/signup -d "username=a&password=x&role=admin"

# Duplicate parameter — safe value first, real payload second:
curl -X POST http://localhost:8703/api/signup -d "username=b&password=x&role=user&role=admin"
curl "http://localhost:8703/admin?username=b"
```

## What's Actually Happening

```js
// Validation checks the FIRST occurrence:
const roleForValidation = Array.isArray(rawRole) ? rawRole[0] : rawRole;

// ...but storage uses the LAST occurrence:
const roleForStorage = Array.isArray(rawRole) ? rawRole[rawRole.length - 1] : rawRole;
```
When `role` is sent twice, Express's body parser turns it into an array (`['user', 'admin']`). The validation logic and the object-construction logic were written independently and each grabbed a different element from that array — validation approves `role[0]` ("user"), but the record that actually gets saved is built from `role[last]` ("admin"). Real fix: parse and validate exactly once, reuse that single resolved value everywhere downstream, and explicitly reject (rather than silently pick one) any request that sends a parameter more than once where only one value is ever expected.
