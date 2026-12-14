# User Enumeration — Hard

**Category:** 01-auth (Login/Signup)
**Stack:** Node.js / Express
**Difficulty:** Hard — login is genuinely fixed; the bug moved to another flow

## Objective

`/login` is fully fixed here — identical message, equalized timing. Don't waste time on it. This app also has a "Forgot password" flow — find the enumeration bug there, confirm the admin's email address, and submit it to `/confirm-email` to get the flag.

Flag: `FLAG{user_enum_hard_ok}`

## How to Run

```bash
chmod +x run.sh
./run.sh   # port 8103
```
Visit: `http://localhost:8103/login` and `http://localhost:8103/forgot-password`

## Tools to Use

- **Burp Suite Comparer** — send two forgot-password responses (one for a real-looking email, one for a fake one) to Comparer and diff them byte-for-byte. This is exactly the tool built for this kind of bug.
- **curl** with `-w "%{size_download}\n"` — quick command-line equivalent if you don't want to fire up Burp for this one.

## Hints

1. Confirm for yourself that `/login` really is fixed now (identical text, no timing gap) — don't get stuck there.
2. Check the forgot-password flow. The message text is identical for any email you submit. Text isn't the only thing that can differ between two HTTP responses, though.
3. Compare the exact response size (bytes) between a real-looking email and an obviously fake one.
4. Once you've got a working email format and confirmed a size difference, the account usernames from earlier labs in this category follow the same naming pattern as this app's email addresses.

## Curl Hints

```bash
curl -s -o /dev/null -w "%{size_download}\n" -X POST http://localhost:8103/forgot-password -d "email=admin@corp.local"
curl -s -o /dev/null -w "%{size_download}\n" -X POST http://localhost:8103/forgot-password -d "email=totallyfake@corp.local"
# note the byte difference

curl -s -X POST http://localhost:8103/confirm-email -d "email=admin@corp.local"
```

## What's Actually Happening

```js
const trackingPixel = found ? '<div style="display:none" id="rt">1</div>' : '';
res.status(200).send(`... ${trackingPixel} ...`);
```
A hidden element gets included in the HTML only when the account was found. It's invisible in the browser and the visible text is identical either way — but it adds bytes to the response, which shows up as a `Content-Length` difference. This mirrors real bugs where a "fix" only checks the visible/obvious signal (message text, status code) and misses that the response still isn't byte-identical.
