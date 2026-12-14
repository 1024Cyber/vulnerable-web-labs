/**
 * web-labs :: 06-injection :: Command Injection — Medium
 *
 * The lookup tool now blocks the obvious shell metacharacters:
 * semicolons, ampersands, pipes, backticks, dollar signs. A shell
 * doesn't need any of those to run a second command — a newline works
 * exactly the same way.
 *
 * 🚨 VULNERABLE: the denylist never checks for `\n`.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const PORT = process.env.PORT || 14302;
const HOST = process.env.HOST || '0.0.0.0';

const FLAG = 'FLAG{command_injection_medium_ok}';
fs.writeFileSync(path.join(__dirname, 'secret.txt'), FLAG + '\n');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🌐 DNS Lookup Tool (Medium)</h1>
    <p>POST /api/lookup {"host":"..."} — ; &amp; | and backticks are blocked.</p>
  </body></html>`);
});

// 🚨 VULNERABLE — blocks ; & | ` $, but not newlines, which a shell
// treats as a command separator exactly the same way.
app.post('/api/lookup', (req, res) => {
  const host = String((req.body && req.body.host) || '');
  if (/[;&|`$]/.test(host)) {
    return res.status(400).json({ error: 'forbidden character detected' });
  }
  const command = `getent hosts ${host}`;
  console.log('[SHELL EXECUTED]', JSON.stringify(command));
  exec(command, { timeout: 5000, cwd: __dirname }, (err, stdout, stderr) => {
    res.json({ stdout, stderr: stderr || (err ? err.message : '') });
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DNS Lookup Tool] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[DNS Lookup Tool] Visit http://localhost:' + PORT + ' to begin.\n');
});
