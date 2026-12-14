/**
 * web-labs :: 06-injection :: LDAP Injection — Medium
 *
 * DirectoryAuth now blocks the `*` wildcard character — the obvious
 * fix once you've seen the easy tier. LDAP filter syntax has two other
 * structural characters, `(` and `)`, that let an attacker restructure
 * the ENTIRE filter logic, not just supply a wildcard value.
 *
 * 🚨 VULNERABLE: unbalanced parentheses let an injected value terminate
 * the intended AND clause early and open a new, unrelated branch —
 * everything the application appends after that point becomes inert
 * trailing text.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 14602;
const HOST = process.env.HOST || '0.0.0.0';

const ADMIN_PASSWORD = crypto.randomBytes(12).toString('hex');
const directory = [{ uid: 'admin', userPassword: ADMIN_PASSWORD, secret: 'FLAG{ldap_injection_medium_ok}' }];

function parseFilter(str, posRef) {
  if (str[posRef.i] !== '(') throw new Error('expected (');
  posRef.i++;
  let node;
  if (str[posRef.i] === '&' || str[posRef.i] === '|') {
    const op = str[posRef.i] === '&' ? 'and' : 'or';
    posRef.i++;
    const children = [];
    while (str[posRef.i] === '(') children.push(parseFilter(str, posRef));
    node = { type: op, children };
  } else if (str[posRef.i] === '!') {
    posRef.i++;
    node = { type: 'not', child: parseFilter(str, posRef) };
  } else {
    const start = posRef.i;
    while (str[posRef.i] !== ')') {
      if (posRef.i >= str.length) throw new Error('unterminated filter');
      posRef.i++;
    }
    const simple = str.slice(start, posRef.i);
    const eq = simple.indexOf('=');
    if (eq === -1) throw new Error('invalid simple filter');
    node = { type: 'simple', attr: simple.slice(0, eq), value: simple.slice(eq + 1) };
  }
  if (str[posRef.i] !== ')') throw new Error('expected )');
  posRef.i++;
  return node;
}
function evaluateFilter(node, entry) {
  switch (node.type) {
    case 'and': return node.children.every((c) => evaluateFilter(c, entry));
    case 'or': return node.children.some((c) => evaluateFilter(c, entry));
    case 'not': return !evaluateFilter(node.child, entry);
    case 'simple': {
      const actual = entry[node.attr];
      if (actual === undefined) return false;
      if (node.value === '*') return true;
      if (node.value.includes('*')) {
        const pattern = '^' + node.value.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$';
        return new RegExp(pattern).test(actual);
      }
      return actual === node.value;
    }
    default: return false;
  }
}
function search(filterStr, entries) {
  const node = parseFilter(filterStr, { i: 0 });
  return entries.filter((e) => evaluateFilter(node, e));
}

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>📇 DirectoryAuth — LDAP Injection (Medium)</h1>
    <p>POST /api/login {"username":"...","password":"..."} — "*" is blocked now.</p>
  </body></html>`);
});

// 🚨 VULNERABLE — blocks `*` but not `(` or `)`.
app.post('/api/login', (req, res) => {
  const username = String((req.body && req.body.username) || '');
  const password = String((req.body && req.body.password) || '');
  if (username.includes('*') || password.includes('*')) {
    return res.status(400).json({ error: 'forbidden character detected' });
  }
  const filterStr = `(&(uid=${username})(userPassword=${password}))`;
  console.log('[LDAP FILTER]', filterStr);
  try {
    const matches = search(filterStr, directory);
    if (matches.length === 0) return res.status(401).json({ error: 'invalid credentials' });
    res.json({ status: 'ok', secret: matches[0].secret });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DirectoryAuth] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[DirectoryAuth] Visit http://localhost:' + PORT + ' to begin.\n');
});
