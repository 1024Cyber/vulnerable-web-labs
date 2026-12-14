/**
 * web-labs :: 07-api :: GraphQL Introspection & Query Abuse — Easy
 *
 * EmployeeDirectory exposes a GraphQL API. The UI only ever queries
 * `username` and `email` — but the schema itself carries a
 * `secretFlag` field nobody meant to be reachable by a real client.
 * Introspection is left fully enabled (the library default), so
 * finding it takes nothing more than asking the schema what fields
 * exist.
 *
 * 🚨 VULNERABLE: the `__schema` introspection query is unrestricted.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { buildSchema, graphql } = require('graphql');

const PORT = process.env.PORT || 15401;
const HOST = process.env.HOST || '0.0.0.0';

const schema = buildSchema(`
  type User {
    id: ID
    username: String
    email: String
    secretFlag: String
  }
  type Query {
    user(id: ID!): User
  }
`);

const users = [{ id: '1', username: 'victim', email: 'victim@corp.example', secretFlag: 'FLAG{graphql_abuse_easy_ok}' }];
const root = { user: ({ id }) => users.find((u) => u.id === id) };

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🧑‍💼 EmployeeDirectory — GraphQL Abuse (Easy)</h1>
    <p>POST /graphql {"query":"..."}</p>
  </body></html>`);
});

// 🚨 VULNERABLE — introspection is unrestricted; graphql-js answers
// any valid query, including __schema, by default.
app.post('/graphql', async (req, res) => {
  const { query } = req.body || {};
  const result = await graphql({ schema, source: String(query || ''), rootValue: root });
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[EmployeeDirectory] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[EmployeeDirectory] Visit http://localhost:' + PORT + ' to begin.\n');
});
