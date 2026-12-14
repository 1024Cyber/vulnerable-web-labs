# Mass Assignment — Easy (Direct Role Field)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express (JSON API)
**Difficulty:** Easy — the entire request body is trusted, no allowlist

## Real-World Context

This is one of the most common real privilege-escalation bug classes (OWASP API3/API6). It's the exact bug in the famous Egor Homakov GitHub disclosure from 2012, and it's still routinely found and paid today — the signup/profile-update endpoint binds the whole request body to the user model with no field allowlist.

## Objective

Sign up with an admin role, even though the signup form only exposes username/password fields.

Flag: `FLAG{mass_assignment_easy_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8701
```
Visit: `http://localhost:8701/signup` (JSON API at `/api/signup`)

## Tools to Use

- **Burp Suite Repeater** — capture the signup request the form actually sends, then add a field to the JSON body that the UI never exposed.
- **curl** — quickest way to test this directly.

## Hints

1. Sign up normally through the form first and note the JSON body it sends (`{"username":..., "password":...}`).
2. The UI only exposes two fields, but that doesn't mean the API only accepts two fields. What other fields might a "user" object plausibly have?
3. Add `"role":"admin"` to the JSON body and send it as your own signup request.

## Curl Hints

```bash
curl -X POST http://localhost:8701/api/signup \
  -H "Content-Type: application/json" \
  -d '{"username":"attacker","password":"x","role":"admin"}'

curl "http://localhost:8701/admin?username=attacker"
```

## What's Actually Happening

```js
const newUser = { role: 'user', ...body }; // 🚨 body can override role
```
Spreading the raw request body onto the user object means any field the client includes overwrites the default. Real fix: build the new record from an explicit allowlist of fields the client is actually permitted to set (`{ username: body.username, password: body.password }`) — never spread untrusted input directly onto a privileged object.
