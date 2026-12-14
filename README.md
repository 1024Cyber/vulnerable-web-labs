# 🕸️ web-labs — Web Security Training Labs (Bug Bounty Prep)

Self-hosted, realistic vulnerable web apps. No Docker. Real bugs from real disclosed reports.

> [!WARNING]
> **Spoilers ahead!** To challenge yourself fully, don't peek at [SOLVING-GUIDE.md](SOLVING-GUIDE.md) until you've given each lab a real try.

## Quick Start

```bash
clone this repo: git clone https://github.com/1024Cyber/vulnerable-web-labs.git
cd vulnerable-web-labs
chmod +x start.sh
./start.sh
```

Open `http://localhost:9999` — start and stop any lab with one click.

**Burp Suite:** proxy your browser through `127.0.0.1:8080` before starting any lab.

### Seeing lab traffic in Burp Suite

Browsers usually skip the proxy for `localhost`, so use a custom hostname:

```bash
grep -qw vulnerable-web-labs /etc/hosts || echo "127.0.0.1 vulnerable-web-labs" | sudo tee -a /etc/hosts
```
Then open http://vulnerable-web-labs:9999

> Each of the lab when started on a new tab auto redirects to `localhost`. so manually change it so request shows up in burp.
---

## Categories

### Category 01 — Authentication (Login/Signup)
**12 labs × 3 tiers = 36 apps + 1 boss app (SocialConnect)**

| # | Topic | Easy | Medium | Hard |
|---|-------|------|--------|------|
| 01 | SQLi Login Bypass | Classic `'--` | Naive blacklist bypass | Hidden endpoint UNION injection |
| 02 | User Enumeration | Error messages | Timing side-channel | Content-Length side-channel |
| 03 | Brute Force / No Rate Limit | Zero protection | X-Forwarded-For bypass | TOCTOU counter race |
| 04 | Session Fixation | No regeneration | Old session aliased | Magic-link bypasses fix |
| 05 | JWT Bugs | alg:none | Weak crackable secret | RS256→HS256 algorithm confusion |
| 06 | 2FA/OTP Bypass | Client-trusted flag | Resend resets counter | Code not bound to user |
| 07 | Password Reset | Predictable token | Host Header Injection | X-Forwarded-Host bypass |
| 08 | Mass Assignment | Direct role field | Incomplete blocklist | HTTP Parameter Pollution |
| 09 | OAuth CSRF | No state param | State not session-bound | redirect_uri code theft |
| 10 | Open Redirect | Unvalidated next | Protocol-relative `//` | URL userinfo `@` bypass |
| 11 | Account Takeover | OAuth identity injection | Preemptive unverified email | CSRF on email change |
| 12 | Clickjacking | No frame headers | JS frame-buster sandboxed | Unprotected legacy route |

**Boss — SocialConnect (port 9000)**
Chain: SQLi login bypass → JWT weak secret → forge superadmin token → OAuth CSRF for persistent access

---

### Category 02 — Rate Limiting
**7 labs × 3 tiers = 21 apps + 1 boss app (ThrottleBank)**

| # | Topic | Easy | Medium | Hard |
|---|-------|------|--------|------|
| 01 | Login / Cred Stuffing | No limit | X-Real-IP bypass | Counter resets on success |
| 02 | OTP Brute Force | No limit | Per-session (rotate sessions) | Client-supplied rate-limit key |
| 03 | Password Reset Exhaustion | No limit, no expiry | 24h expiry + unlimited verify | Resend resets counter |
| 04 | Registration Spam | No limit | X-Forwarded-For bypass | Domain limit → subdomain bypass |
| 05 | API / GraphQL Batching | No limit on REST | Unlimited API key issuance | 200 GraphQL ops in 1 HTTP request |
| 06 | Race Condition | Coupon TOCTOU | Balance double-spend | Free trial claim race |
| 07 | Distributed Bypass | UA-only limit | IP + UA (both client-controlled) | Multi-header fingerprint enumeration |

**Boss — ThrottleBank (port 10000)**
Chain: credential stuffing → OTP brute force → TOCTOU race on transfer → drain account

---

## Port Map

| Resource | Port |
|----------|------|
| Dashboard | 9999 |
| Auth Boss (SocialConnect) | 9000 |
| RL Boss (ThrottleBank) | 10000 |
| Auth labs | 8001–9103 |
| Rate-limit labs | 10001–10603 |

---

## Tools Referenced in Lab READMEs

- **Burp Suite** (Proxy, Repeater, Intruder, Comparer, JWT Editor, Turbo Intruder extensions)
- **curl** — every lab has curl-based exploit hints
- **jwt_tool** — for JWT labs (category 01, labs 5-9)
- **hashcat** — JWT weak-secret cracking (mode 16500)
- **Python 3** — race condition exploits (stdlib threading only)
- **ffuf / gobuster** — where endpoint discovery matters

## Requirements

- Node.js ≥ 18
- Python 3 (for companion scripts in labs 7, 9, 10 and race condition exploit examples)
- No database, no services, no config — every lab is completely self-contained

---
If you enjoyed playing with this labs or for collab reach out to me on X: https://x.com/1024cyber or mail: 1024.labz@proton.me
