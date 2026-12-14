# Excessive Data Exposure — Easy

**Category:** 07-api
**Flag:** `FLAG{excessive_data_exposure_easy_ok}`

## Objective

The UI only shows a name and email. Check what the API actually sends.

## Run

```bash
./run.sh   # port 15001
```

## Curl

```bash
curl -s -X POST http://localhost:15001/register -H 'Content-Type: application/json' -d '{"username":"attacker","password":"p"}'
TOKEN=$(curl -s -X POST http://localhost:15001/login -H 'Content-Type: application/json' -d '{"username":"attacker"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")

curl -s http://localhost:15001/api/users/1 -H "Authorization: Bearer $TOKEN"
```

## The Bug

```js
app.get('/api/users/:id', auth, (req, res) => {
  res.json(user);   // 🚨 the entire stored object, not a chosen subset
});
```

"The frontend only displays X" is not the same thing as "the API only
returns X." Trusting the client to politely ignore fields it didn't
ask for is the single most common cause of this bug class — an API
should decide what to send, not what to hide.
