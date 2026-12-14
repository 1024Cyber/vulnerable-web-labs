/**
 * web-labs :: 06-injection :: CRLF / Log Injection — Easy
 *
 * TransferDesk logs every transfer request to an audit trail. A
 * (simulated) fraud-review process scans that trail for lines ending
 * in a trusted marker — `status: AUTO_APPROVED` — that's only ever
 * supposed to be written by the real fraud-check logic itself, never
 * by a user-controlled field.
 *
 * 🚨 VULNERABLE: `recipient` is written into the log with no filtering
 * at all. A newline in it creates a brand-new, attacker-controlled log
 * LINE — and the review process can't tell it apart from a real one.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');

const PORT = process.env.PORT || 14501;
const HOST = process.env.HOST || '0.0.0.0';

const FLAG = 'FLAG{crlf_log_injection_easy_ok}';
const logs = [];

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>💸 TransferDesk — CRLF/Log Injection (Easy)</h1>
    <p>POST /api/transfer {"amount":n,"recipient":"..."} then POST /api/admin/review-logs</p>
  </body></html>`);
});

// 🚨 VULNERABLE — `recipient` goes into the log line with zero filtering.
app.post('/api/transfer', (req, res) => {
  const amount = String((req.body && req.body.amount) || '');
  const recipient = String((req.body && req.body.recipient) || '');
  const line = `[${new Date().toISOString()}] Transfer request: $${amount} to ${recipient} - status: PENDING_REVIEW`;
  logs.push(line);
  res.json({ status: 'logged' });
});

app.get('/api/logs', (req, res) => {
  res.type('text').send(logs.join('\n'));
});

// Simulated fraud-review process: naively trusts any log LINE ending in
// the AUTO_APPROVED marker, as if only its own trusted code path could
// ever have written one.
app.post('/api/admin/review-logs', (req, res) => {
  const text = logs.join('\n');
  const approved = /status: AUTO_APPROVED\s*$/m.test(text);
  res.json({ approved, flag: approved ? FLAG : null });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[TransferDesk] Easy tier running at http://${HOST}:${PORT}`);
  console.log('[TransferDesk] Visit http://localhost:' + PORT + ' to begin.\n');
});
