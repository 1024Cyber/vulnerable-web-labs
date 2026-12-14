# User Enumeration — Easy

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Easy — distinct error messages

## Objective

Confirm a valid username on this system, then log into it.

Flag: `FLAG{user_enum_easy_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8101
```
Visit: `http://localhost:8101/login`

## Tools to Use

- **Burp Suite** (Proxy + Intruder) — send a login attempt to Intruder, put a username wordlist in the `username` field, and look for a difference in the response between entries.
- **curl** — for quick manual checks once you've spotted the pattern.

## Hints

1. Try logging in with an obviously fake username and a random password. Note the exact wording of the error.
2. Now try a username that seems plausible (`admin`) with a wrong password. Compare the wording.
3. If the two messages differ, you've got an oracle for which usernames exist.
4. Once you've confirmed `admin` is valid, the password is a common Game of Thrones reference (mixed case, no spaces).

## Curl Hints

```bash
curl -s -X POST http://localhost:8101/login -d "username=doesnotexist&password=x"
curl -s -X POST http://localhost:8101/login -d "username=admin&password=x"
# compare the two response bodies

curl -s -X POST http://localhost:8101/login -d "username=admin&password=W1nter-Is-Coming!"
```

## What's Actually Happening

```js
if (!user) return res.status(401).send('No account found with that username...');
if (user.password !== password) return res.status(401).send('Incorrect password...');
```
Two distinct branches, two distinct messages. Real fix: return the exact same message and status code regardless of which check failed.
