/**
 * web-labs :: 06-injection :: Command Injection — Hard
 *
 * `host` is now validated with a strict allowlist — only letters,
 * digits, dots and hyphens — genuinely closing every shell-metacharacter
 * trick from the earlier tiers. A newer "also do a reverse lookup"
 * option, added for a convenience feature, builds a second shell
 * command segment from its own field — which was never validated at
 * all.
 *
 * 🚨 VULNERABLE: `reverse` is concatenated into the command with zero
 * checks, even though `host` right next to it is airtight.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const PORT = process.env.PORT || 14303;
const HOST = process.env.HOST || '0.0.0.0';

const FLAG = 'FLAG{command_injection_hard_ok}';
fs.writeFileSync(path.join(__dirname, 'secret.txt'), FLAG + '\n');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🌐 DNS Lookup Tool (Hard)</h1>
    <p>POST /api/lookup {"host":"...","reverse":"..."} — optional reverse lookup too.</p>
  </body></html>`);
});

app.post('/api/lookup', (req, res) => {
  const host = String((req.body && req.body.host) || '');
  // ✅ strict allowlist — genuinely closes every metacharacter trick.
  if (!/^[a-zA-Z0-9.\-]+$/.test(host)) {
    return res.status(400).json({ error: 'invalid host format' });
  }

  let command = `getent hosts ${host}`;

  // 🚨 VULNERABLE — `reverse`, a newer convenience field, has no
  // validation whatsoever.
  const reverse = (req.body && req.body.reverse) || '';
  if (reverse) {
    command += ` && getent hosts ${reverse}`;
  }

  console.log('[SHELL EXECUTED]', JSON.stringify(command));
  exec(command, { timeout: 5000, cwd: __dirname }, (err, stdout, stderr) => {
    res.json({ stdout, stderr: stderr || (err ? err.message : '') });
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DNS Lookup Tool] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[DNS Lookup Tool] Visit http://localhost:' + PORT + ' to begin.\n');
});
