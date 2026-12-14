# GraphQL Introspection & Query Abuse — Hard

**Category:** 07-api
**Flag:** `FLAG{graphql_abuse_hard_ok}`

## Objective

Both `__schema` and `__type` are blocked — introspection is genuinely
closed. The GraphQL server still wants to be helpful when you make a
typo.

## Run

```bash
./run.sh   # port 15403
```

## Curl

```bash
curl -s -X POST http://localhost:15403/graphql \
  -H 'Content-Type: application/json' \
  -d '{"query":"{ user(id: \"1\") { secretFlagX } }"}'
```

Read the error message, then query the real name it suggests.

## The Bug

```js
const result = await graphql({ schema, source: query, rootValue: root });
// 🚨 graphql-js's default error formatter adds "Did you mean X?" for near-miss field names
```

GraphQL's reference implementation suggests the closest valid field
name whenever a query asks for one that doesn't exist — a genuinely
helpful feature for legitimate API consumers debugging a typo, and a
free field-name oracle for anyone probing a schema with introspection
disabled. Disabling introspection closes the map; it doesn't close the
leak.
