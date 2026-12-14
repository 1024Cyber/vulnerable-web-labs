/**
 * web-labs :: 06-injection :: CRLF / Log Injection — Medium
 *
 * TransferDesk now blocks newline characters in `recipient` — or so it
 * thinks. It only checks for `\n`. A lone carriage return, `\r`, is
 * just as much a line terminator to the regex that scans the audit
 * trail (and to most log viewers and terminals).
 *
 * 🚨 VULNERABLE: the filter checks for `\n` only; `\r` alone still
 * creates a new line as far as the review process is concerned.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 14502;
const HOST = process.env.HOST || '0.0.0.0';

const FLAG = 'FLAG{crlf_log_injection_medium_ok}';
const logs = [];

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>💸 TransferDesk — CRLF/Log Injection (Medium)</h1>
    <p>POST /api/transfer — newlines (\\n) in recipient are blocked now.</p>
  </body></html>`);
});

// 🚨 VULNERABLE — only checks for `\n`.
app.post('/api/transfer', (req, res) => {
  const amount = String((req.body && req.body.amount) || '');
  const recipient = String((req.body && req.body.recipient) || '');
  if (recipient.includes('\n')) {
    return res.status(400).json({ error: 'newlines not allowed in recipient' });
  }
  const line = `[${new Date().toISOString()}] Transfer request: $${amount} to ${recipient} - status: PENDING_REVIEW`;
  logs.push(line);
  res.json({ status: 'logged' });
});

app.get('/api/logs', (req, res) => {
  res.type('text').send(logs.join('\n'));
});

app.post('/api/admin/review-logs', (req, res) => {
  const text = logs.join('\n');
  const approved = /status: AUTO_APPROVED\s*$/m.test(text);
  res.json({ approved, flag: approved ? FLAG : null });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[TransferDesk] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[TransferDesk] Visit http://localhost:' + PORT + ' to begin.\n');
});
