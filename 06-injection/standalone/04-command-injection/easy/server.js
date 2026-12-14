/**
 * web-labs :: 06-injection :: Command Injection — Easy
 *
 * DNS Lookup Tool — resolves a hostname by shelling out to `getent
 * hosts <hostname>`. The hostname goes straight into the shell command
 * string with zero sanitization.
 *
 * 🚨 VULNERABLE: POST /api/lookup {host} builds a shell command via
 * string concatenation and runs it with a real shell (`exec`).
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const PORT = process.env.PORT || 14301;
const HOST = process.env.HOST || '0.0.0.0';

const FLAG = 'FLAG{command_injection_easy_ok}';
fs.writeFileSync(path.join(__dirname, 'secret.txt'), FLAG + '\n');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🌐 DNS Lookup Tool (Easy)</h1>
    <p>POST /api/lookup {"host":"..."} — resolves a hostname.</p>
  </body></html>`);
});

// 🚨 VULNERABLE — raw shell command built via string concatenation.
app.post('/api/lookup', (req, res) => {
  const host = String((req.body && req.body.host) || '');
  const command = `getent hosts ${host}`;
  console.log('[SHELL EXECUTED]', command);
  exec(command, { timeout: 5000, cwd: __dirname }, (err, stdout, stderr) => {
    res.json({ stdout, stderr: stderr || (err ? err.message : '') });
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[DNS Lookup Tool] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[DNS Lookup Tool] Visit http://localhost:' + PORT + ' to begin.\n');
});
