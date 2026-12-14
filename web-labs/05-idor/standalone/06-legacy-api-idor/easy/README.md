# Legacy API IDOR — Easy

**Category:** 05-idor
**Flag:** `FLAG{legacy_api_idor_easy_ok}`

## Objective

v2 checks ownership properly. v1, kept "for backwards compatibility,"
is still live.

## Run

```bash
./run.sh   # port 13501
```

## Curl

```bash
curl -s http://localhost:13501/api/v1/tasks/1
```

No login required at all.

## The Bug

```js
app.get('/api/v1/tasks/:id', (req, res) => {   // 🚨 no `auth`, no ownership check
  res.json(task);
});
```

An old, deprecated API version is often the weakest link — security
fixes land on the current version and never get backported.
