/**
 * web-labs :: 06-injection :: ReportVault (Boss App)
 *
 * ReportVault is an internal reporting platform. Three injection
 * techniques from this category chain together, each stage unlocked
 * by a secret the previous stage leaked:
 *
 *   Stage 1 (SQL injection, UNION-based)   -> leak a staff API token
 *     from a hidden table
 *       -> Stage 2 (OS command injection,
 *                   gated behind the token) -> leak a render key by
 *          reading a local file through command execution
 *            -> Stage 3 (server-side template
 *                        injection, gated behind
 *                        BOTH secrets)        -> full RCE reads the
 *               master flag file directly
 *
 * Build conventions: 🚨 marks each vulnerable spot. DO NOT deploy this
 * anywhere but your isolated local lab.
 */

const express = require('express');
const initSqlJs = require('sql.js');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 14000;
const HOST = process.env.HOST || '0.0.0.0';

const STAFF_TOKEN = 'stf_' + crypto.randomBytes(10).toString('hex');
const RENDER_KEY = 'rk_' + crypto.randomBytes(10).toString('hex');

fs.writeFileSync(path.join(__dirname, 'render-key.txt'), RENDER_KEY + '\n');
fs.writeFileSync(path.join(__dirname, 'master-flag.txt'), 'RVB{sqli_leak_command_injection_leak_ssti_full_rce_chain}\n');

let db;
async function initDb() {
  const SQL = await initSqlJs();
  db = new SQL.Database();
  db.run(`CREATE TABLE reports (id INTEGER PRIMARY KEY, title TEXT, summary TEXT);`);
  db.run(`CREATE TABLE staff (id INTEGER PRIMARY KEY, name TEXT, api_token TEXT);`);
  db.run(`
    INSERT INTO reports (title, summary) VALUES
      ('Q3 Revenue', 'Quarterly revenue summary for the board.'),
      ('Headcount Plan', 'Hiring plan for next fiscal year.');
  `);
  db.run(`INSERT INTO staff (name, api_token) VALUES ('ops-bot', '${STAFF_TOKEN}');`);
}

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>ReportVault</title>
  <style>body{font-family:'Segoe UI',system-ui,sans-serif;background:#141a1f;color:#dfe8ee;max-width:760px;margin:40px auto;padding:0 16px}
  .card{background:#1d262e;border:1px solid #2e3c47;border-radius:8px;padding:24px;margin-bottom:16px}</style>
  </head><body>
    <div class="card" style="text-align:center;padding:48px 24px">
      <h1>📊 ReportVault</h1>
      <p style="color:#8ea3ae">Internal reporting platform. Search reports, run diagnostics, render custom report templates.</p>
    </div>
    <div class="card">
      <h1>🔍 Hacker Note</h1>
      <p style="color:#8ea3ae;font-size:0.9em;margin:0">
        Three injection techniques chain here: a SQL injection leaks a
        staff API token, that token unlocks a command-injection diagnostic
        tool which leaks a render key, and both secrets together unlock a
        template-rendering endpoint with full server-side RCE. See README.md.
      </p>
    </div>
  </body></html>`);
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 1 — SQL Injection (UNION-based) → leak the staff API token
// ═══════════════════════════════════════════════════════════════════════════

// 🚨 VULNERABLE — raw string concatenation into SQL.
app.get('/api/reports/search', (req, res) => {
  const q = String(req.query.q || '');
  const query = `SELECT id, title, summary FROM reports WHERE title LIKE '%${q}%'`;
  console.log('[SQL EXECUTED]', query);
  try {
    const resultSets = db.exec(query);
    const rows = [];
    for (const rs of resultSets) {
      for (const v of rs.values) rows.push(Object.fromEntries(rs.columns.map((c, i) => [c, v[i]])));
    }
    res.json({ results: rows });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 2 — OS Command Injection (gated behind the Stage 1 token) → leak
// the render key by reading a local file
// ═══════════════════════════════════════════════════════════════════════════

function requireStaffToken(req, res, next) {
  if (req.headers['x-staff-token'] !== STAFF_TOKEN) {
    return res.status(403).json({ error: 'valid staff token required' });
  }
  next();
}

// 🚨 VULNERABLE — raw shell command built via string concatenation.
app.post('/api/diagnostics/ping', requireStaffToken, (req, res) => {
  const host = String((req.body && req.body.host) || '');
  const command = `getent hosts ${host}`;
  console.log('[SHELL EXECUTED]', command);
  exec(command, { timeout: 5000, cwd: __dirname }, (err, stdout, stderr) => {
    res.json({ stdout, stderr: stderr || (err ? err.message : '') });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 3 — Server-Side Template Injection (gated behind BOTH secrets)
// → full RCE reads the master flag file
// ═══════════════════════════════════════════════════════════════════════════

function renderTemplate(template) {
  return String(template).replace(/\{\{(.*?)\}\}/g, (_, expr) => {
    try {
      const fn = new Function('return (' + expr + ')');
      return String(fn());
    } catch (e) {
      return '[error: ' + e.message + ']';
    }
  });
}

// 🚨 VULNERABLE — once past the gate, zero sandboxing on the template.
app.post('/api/reports/render', requireStaffToken, (req, res) => {
  const renderKey = String((req.body && req.body.renderKey) || '');
  if (renderKey !== RENDER_KEY) {
    return res.status(403).json({ error: 'valid render key required' });
  }
  const template = String((req.body && req.body.template) || '');
  res.json({ output: renderTemplate(template) });
});

app.get('/api/chain-status', (req, res) => {
  res.json({
    stage1_hint: "GET /api/reports/search?q=<UNION SELECT id,name,api_token FROM staff -- > leaks the staff API token.",
    stage2_hint: 'POST /api/diagnostics/ping {host} with header X-Staff-Token: <leaked token> and a command-injection payload in host reads render-key.txt in this directory.',
    stage3_hint: 'POST /api/reports/render {template, renderKey} with the same X-Staff-Token header and the leaked renderKey. Use a {{...}} SSTI payload via process.binding(\'spawn_sync\') to cat master-flag.txt.',
    flag_lives_in: 'master-flag.txt, read via the Stage 3 RCE',
  });
});

initDb().then(() => {
  app.listen(PORT, HOST, () => {
    console.log(`\n[ReportVault] Boss app running at http://${HOST}:${PORT}`);
    console.log('[ReportVault] Visit http://localhost:' + PORT + ' to begin.\n');
  });
});
