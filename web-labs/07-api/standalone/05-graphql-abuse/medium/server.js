/**
 * web-labs :: 07-api :: GraphQL Introspection & Query Abuse — Medium
 *
 * EmployeeDirectory now rejects any query mentioning `__schema` — a
 * quick text-based fix for "introspection is too revealing." GraphQL
 * has a SECOND, independent introspection entry point, `__type`, that
 * can enumerate a specific type's fields all on its own, with no
 * `__schema` query involved at all.
 *
 * 🚨 VULNERABLE: the denylist checks for the string "__schema" only.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { buildSchema, graphql } = require('graphql');

const PORT = process.env.PORT || 15402;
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

const users = [{ id: '1', username: 'victim', email: 'victim@corp.example', secretFlag: 'FLAG{graphql_abuse_medium_ok}' }];
const root = { user: ({ id }) => users.find((u) => u.id === id) };

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🧑‍💼 EmployeeDirectory — GraphQL Abuse (Medium)</h1>
    <p>POST /graphql {"query":"..."} — "__schema" queries are rejected now.</p>
  </body></html>`);
});

// 🚨 VULNERABLE — blocks the literal substring "__schema" only;
// "__type" is a separate introspection field this check never considers.
app.post('/graphql', async (req, res) => {
  const query = String((req.body && req.body.query) || '');
  if (/__schema/i.test(query)) {
    return res.status(400).json({ errors: [{ message: 'introspection is disabled' }] });
  }
  const result = await graphql({ schema, source: query, rootValue: root });
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[EmployeeDirectory] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[EmployeeDirectory] Visit http://localhost:' + PORT + ' to begin.\n');
});
