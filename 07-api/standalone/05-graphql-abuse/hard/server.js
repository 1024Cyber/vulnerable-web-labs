/**
 * web-labs :: 07-api :: GraphQL Introspection & Query Abuse — Hard
 *
 * Both `__schema` and `__type` are blocked now — every introspection
 * entry point is genuinely closed. The sensitive field is still just
 * as reachable by name as it always was, and GraphQL's own default
 * error formatting helpfully suggests the correct field name whenever
 * you query a close-but-wrong one.
 *
 * 🚨 VULNERABLE: a validation error for an unknown field includes a
 * "Did you mean X?" suggestion naming the real field.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const { buildSchema, graphql } = require('graphql');

const PORT = process.env.PORT || 15403;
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

const users = [{ id: '1', username: 'victim', email: 'victim@corp.example', secretFlag: 'FLAG{graphql_abuse_hard_ok}' }];
const root = { user: ({ id }) => users.find((u) => u.id === id) };

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🧑‍💼 EmployeeDirectory — GraphQL Abuse (Hard)</h1>
    <p>POST /graphql {"query":"..."} — introspection is fully blocked now.</p>
  </body></html>`);
});

// ✅ FIXED — blocks both real introspection entry points.
app.post('/graphql', async (req, res) => {
  const query = String((req.body && req.body.query) || '');
  if (/__schema|__type/i.test(query)) {
    return res.status(400).json({ errors: [{ message: 'introspection is disabled' }] });
  }
  // 🚨 VULNERABLE — graphql-js's DEFAULT error formatting includes a
  // "Did you mean ...?" suggestion for near-miss field names.
  const result = await graphql({ schema, source: query, rootValue: root });
  res.json(result);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[EmployeeDirectory] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[EmployeeDirectory] Visit http://localhost:' + PORT + ' to begin.\n');
});
