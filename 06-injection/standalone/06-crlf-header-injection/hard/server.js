/**
 * web-labs :: 06-injection :: CRLF / Log Injection — Hard
 *
 * TransferDesk blocks both `\n` and `\r` now — "every newline
 * character," as far as most developers think of them. JavaScript's
 * own regex engine disagrees: `^`/`$` in multiline mode also treat the
 * Unicode LINE SEPARATOR (U+2028) and PARAGRAPH SEPARATOR (U+2029) as
 * line terminators — characters almost nobody remembers to filter.
 *
 * 🚨 VULNERABLE: the denylist covers `\r\n` comprehensively and misses
 * two characters that do the exact same job.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 14503;
const HOST = process.env.HOST || '0.0.0.0';

const FLAG = 'FLAG{crlf_log_injection_hard_ok}';
const logs = [];

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>💸 TransferDesk — CRLF/Log Injection (Hard)</h1>
    <p>POST /api/transfer — \\r and \\n are both blocked in recipient now.</p>
  </body></html>`);
});

// 🚨 VULNERABLE — blocks \r and \n comprehensively, but not U+2028 / U+2029.
app.post('/api/transfer', (req, res) => {
  const amount = String((req.body && req.body.amount) || '');
  const recipient = String((req.body && req.body.recipient) || '');
  if (/[\r\n]/.test(recipient)) {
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
  console.log(`\n[TransferDesk] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[TransferDesk] Visit http://localhost:' + PORT + ' to begin.\n');
});
