/**
 * web-labs :: 03-xss :: SupportDeskPro (Boss App)
 *
 * SupportDeskPro is a customer support ticketing system with three
 * privilege tiers: Customer (you) -> Support Agent (reviews the new
 * ticket queue) -> Admin (reviews escalations, can issue permanent API
 * keys). Three XSS techniques from this category chain together into
 * full, persistent credential theft:
 *
 *   Stage 1 (stored XSS, denylist gap)        -> steal the AGENT session
 *     -> Stage 2 (JSON-context injection,
 *                 case-sensitive filter gap)   -> steal the ADMIN session
 *       -> Stage 3 (client-side template
 *                   injection, "this" leak)    -> permanent master API key
 *
 * Testability note: reuses the jsdom "bot" pattern from this category's
 * standalone labs — a headless jsdom context visits a page carrying a
 * role's real session cookie and executes whatever script is sitting on
 * it, so every stage stays genuinely curl-automatable. Each stage is
 * gated behind the PREVIOUS stage's stolen cookie, so the chain really
 * does have to be walked in order.
 *
 * Build conventions: 🚨 marks each vulnerable spot. DO NOT deploy this
 * anywhere but your isolated local lab.
 */

const express = require('express');
const cookieParser = require('cookie-parser');
const { JSDOM } = require('jsdom');
const tough = require('tough-cookie');
const crypto = require('crypto');

const PORT = process.env.PORT || 11000;
const HOST = process.env.HOST || '0.0.0.0';

const AGENT_SECRET = 'agent-' + crypto.randomBytes(8).toString('hex');
const ADMIN_SECRET = 'admin-' + crypto.randomBytes(8).toString('hex');
const MASTER_KEY = 'mk-' + crypto.randomBytes(16).toString('hex');

let tickets = [];      // { id, subject, description }
let escalations = [];  // { id, ticketId, note }
let nextTicketId = 1;
let nextEscalationId = 1;
let pendingTemplate = '{{name}}'; // most recently submitted admin template-preview

const stolen = { agentCookie: null, adminCookie: null, masterKey: null };

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());

function page(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
  <title>${title} — SupportDeskPro</title>
  <style>
    body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#141a1f;color:#dfe8ee}
    .wrap{max-width:760px;margin:40px auto;padding:0 16px}
    .card{background:#1d262e;border:1px solid #2e3c47;border-radius:8px;padding:24px;margin-bottom:16px}
    h1{font-size:1.5em;margin:0 0 16px}
    textarea,input{padding:8px 10px;background:#141a1f;border:1px solid #2e3c47;color:#dfe8ee;border-radius:4px;width:85%;box-sizing:border-box;font-family:inherit}
    button{padding:8px 16px;background:#2a9d8f;border:1px solid #4dbfb0;color:#fff;border-radius:4px;cursor:pointer;margin-top:8px}
    a{color:#6fcbe0}
    .ticket{background:#141a1f;border:1px solid #2e3c47;border-radius:6px;padding:12px;margin-bottom:10px}
    pre{background:#141a1f;border:1px solid #2e3c47;padding:12px;border-radius:4px;overflow-x:auto;font-size:0.85em;white-space:pre-wrap;word-break:break-all}
    .tag{display:inline-block;padding:2px 8px;border-radius:12px;font-size:0.75em;font-weight:600;background:#1a2e30;color:#6fcbe0}
  </style></head><body><div class="wrap">${body}</div></body></html>`;
}

// ─── Role gates ──────────────────────────────────────────────────────────────
function requireAgent(req, res, next) {
  if (req.cookies.agent_session !== AGENT_SECRET) {
    return res.status(403).json({ error: 'agent session required' });
  }
  next();
}
function requireAdmin(req, res, next) {
  if (req.cookies.admin_session !== ADMIN_SECRET) {
    return res.status(403).json({ error: 'admin session required' });
  }
  next();
}

// ─── Shared "bot" utility — reused across all 3 stages ──────────────────────
// A headless jsdom context visits `url` carrying a real session cookie for
// the given role and executes any script sitting on the page, exactly like
// the admin bot used throughout this category's standalone labs.
async function visitAsBot(url, cookieName, cookieValue) {
  const jar = new tough.CookieJar();
  jar.setCookieSync(`${cookieName}=${cookieValue}`, url);
  const dom = await JSDOM.fromURL(url, {
    runScripts: 'dangerously',
    resources: 'usable',
    cookieJar: jar,
    beforeParse(window) {
      window.fetch = (input, init) => {
        const resolved = new URL(input, window.location.href).href;
        return fetch(resolved, init);
      };
    },
  });
  await new Promise((r) => setTimeout(r, 1500));
  dom.window.close();
}

app.get('/', (req, res) => {
  res.send(page('SupportDeskPro', `
    <div class="card" style="text-align:center;padding:48px 24px">
      <h1 style="font-size:2em;margin-bottom:8px">🎧 SupportDeskPro</h1>
      <p style="color:#8ea3ae">Submit a support ticket. Our team reviews the queue regularly.</p>
    </div>
    <div class="card">
      <h1>🔍 Hacker Note</h1>
      <p style="color:#8ea3ae;font-size:0.9em;margin:0">
        This boss app chains <strong style="color:#dfe8ee">3 XSS techniques</strong> from this
        category into full, persistent privilege escalation: customer → agent → admin → a
        permanent master API key. Each stage is gated behind the previous stage's stolen
        session cookie — work through them in order. See README.md for the full walkthrough.
      </p>
    </div>
  `));
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 1 — Stored XSS (denylist forgets onload/ontoggle) → steal AGENT cookie
// ═══════════════════════════════════════════════════════════════════════════

// 🚨 VULNERABLE — blocks the obvious `<script`, `onerror`, `onclick`, but
// forgets `onload`/`ontoggle` — same gap as this category's sanitizer-bypass
// easy tier. <svg onload=...> and <details open ontoggle=...> sail through.
function stripObviousXSS(input) {
  return String(input)
    .replace(/<script/gi, '')
    .replace(/onerror/gi, '')
    .replace(/onclick/gi, '');
}

app.post('/tickets', (req, res) => {
  const subject = stripObviousXSS(req.body.subject || '(no subject)');
  const description = stripObviousXSS(req.body.description || '');
  const id = nextTicketId++;
  tickets.push({ id, subject, description });
  res.json({ status: 'created', id });
});

app.get('/tickets', (req, res) => {
  const list = tickets
    .map((t) => `<div class="ticket"><strong>#${t.id} — ${t.subject}</strong><div>${t.description}</div></div>`)
    .join('') || '<p style="color:#8ea3ae">No tickets yet.</p>';
  res.send(page('Ticket Queue', `
    <div class="card">
      <h1>📋 Ticket Queue</h1>
      ${list}
    </div>
  `));
});

app.post('/agent/review-queue', (req, res) => {
  res.json({ status: 'queued', message: 'An agent will review the ticket queue shortly.' });
  visitAsBot(`http://localhost:${PORT}/tickets`, 'agent_session', AGENT_SECRET)
    .catch((e) => console.log('[agent bot error]', e.message));
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 2 — JSON-context injection (exact-case filter) → steal ADMIN cookie
// Requires a valid AGENT session, i.e. requires Stage 1 first.
// ═══════════════════════════════════════════════════════════════════════════

// 🚨 VULNERABLE — blocks only the exact-case literal `</script>`. HTML tag
// matching is case-insensitive, so a mixed-case closing tag ends the real
// <script> block early regardless of where it sits in the source — same gap
// as this category's JSON-context medium tier.
function stripScriptCloseExact(input) {
  return String(input).split('</script>').join('');
}

app.post('/agent/escalate', requireAgent, (req, res) => {
  const ticketId = Number(req.body.ticketId);
  const ticket = tickets.find((t) => t.id === ticketId);
  if (!ticket) return res.status(404).json({ error: 'ticket not found' });
  const note = stripScriptCloseExact(req.body.note || '');
  const id = nextEscalationId++;
  escalations.push({ id, ticketId, note });
  res.json({ status: 'escalated', id });
});

app.get('/escalations', (req, res) => {
  const list = escalations.map((e) => {
    const ticket = tickets.find((t) => t.id === e.ticketId);
    return { id: e.id, ticketId: e.ticketId, subject: ticket ? ticket.subject : '(deleted)', note: e.note };
  });
  // 🚨 VULNERABLE — JSON.stringify does not escape `<`, `/`, or `>`, so a
  // mixed-case `</ScRiPt>` inside a note value reaches the raw HTML
  // unmodified. The browser's HTML tokenizer scans for `</script` case-
  // insensitively wherever it appears — including inside a JS string
  // literal — and ends the real <script> block there.
  res.send(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Escalations — SupportDeskPro</title></head>
  <body style="margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#141a1f;color:#dfe8ee">
  <div style="max-width:760px;margin:40px auto;padding:0 16px">
    <h1>⬆️ Escalated Tickets (Admin Review)</h1>
    <div id="app"></div>
  </div>
  <script>
    window.__ESCALATIONS__ = ${JSON.stringify(list)};
    document.getElementById('app').innerText = 'Loaded ' + window.__ESCALATIONS__.length + ' escalation(s).';
  </script>
  </body></html>`);
});

app.post('/admin/review-escalations', requireAgent, (req, res) => {
  res.json({ status: 'queued', message: 'An admin will review escalations shortly.' });
  visitAsBot(`http://localhost:${PORT}/escalations`, 'admin_session', ADMIN_SECRET)
    .catch((e) => console.log('[admin bot error]', e.message));
});

// ═══════════════════════════════════════════════════════════════════════════
// STAGE 3 — Client-side template injection ("this" leak) → permanent master key
// Requires a valid ADMIN session, i.e. requires Stage 2 first.
// ═══════════════════════════════════════════════════════════════════════════

// ✅ "FIXED" (constructor) — flattens quotes/backticks/whitespace/`+` before
// checking, so it catches the literal word AND split/rejoined attempts to
// spell it (e.g. 'con'+'structor'). Identical hardening to this category's
// template-injection hard tier.
function containsConstructorTrick(input) {
  const flattened = String(input).replace(/['"`\s+]/g, '').toLowerCase();
  return flattened.includes('constructor');
}

app.post('/admin/template-preview', requireAdmin, (req, res) => {
  const template = String(req.body.template || '').slice(0, 2000);
  if (containsConstructorTrick(template)) {
    return res.status(400).json({ error: 'template rejected: contains "constructor"' });
  }
  pendingTemplate = template;
  res.json({ status: 'saved' });
});

app.get('/admin/template-preview-render', (req, res) => {
  res.send(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Template Preview</title></head>
  <body style="margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#141a1f;color:#dfe8ee">
  <div style="max-width:760px;margin:40px auto;padding:0 16px">
    <h1>👁️ Canned-Response Template Preview</h1>
    <div id="output"></div>
  </div>
  <script>
    // 🚨 MiniTemplate — evaluates {{...}} expressions with zero real
    // sandboxing. new Function() runs in non-strict mode by default, and an
    // ordinary (non-method) call's \`this\` defaults to the global object —
    // not undefined, not some isolated scope. Filtering the word
    // "constructor" was never enough: \`this\` already IS the real window,
    // directly, with no property-chain needed to reach it at all.
    function renderTemplate(template) {
      return template.replace(/\\{\\{(.*?)\\}\\}/g, function(_, expr) {
        var fn = new Function('return (' + expr + ')');
        try { return String(fn()); } catch (e) { return '[error]'; }
      });
    }
    document.getElementById('output').textContent =
      renderTemplate(${JSON.stringify(pendingTemplate)});
  </script>
  </body></html>`);
});

app.post('/admin/review-template-preview', requireAdmin, (req, res) => {
  res.json({ status: 'queued', message: 'An admin will preview the template shortly.' });
  visitAsBot(`http://localhost:${PORT}/admin/template-preview-render`, 'admin_session', ADMIN_SECRET)
    .catch((e) => console.log('[admin bot error]', e.message));
});

// Internal admin-only API, reachable only via a forged request carrying a
// genuine admin session value — exactly what Stage 3's payload supplies.
app.get('/admin/api/issue-master-key', (req, res) => {
  const session = String(req.query.session || '');
  if (!session.includes(ADMIN_SECRET)) {
    return res.status(403).json({ error: 'invalid admin session' });
  }
  res.type('text/plain').send(MASTER_KEY);
});

// ─── Shared collector ────────────────────────────────────────────────────────
app.get('/exfil', (req, res) => {
  const role = String(req.query.role || '');
  const data = String(req.query.stolen || req.query.data || '').slice(0, 1000);
  console.log(`[exfil:${role}]`, data);
  if (role === 'agent' && !stolen.agentCookie && data.includes(AGENT_SECRET)) stolen.agentCookie = data;
  if (role === 'admin' && !stolen.adminCookie && data.includes(ADMIN_SECRET)) stolen.adminCookie = data;
  if (role === 'master' && !stolen.masterKey && data.includes(MASTER_KEY)) stolen.masterKey = data;
  res.json({ status: 'logged' });
});

app.get('/api/chain-status', (req, res) => {
  res.json({
    stage1_agent_cookie_stolen: !!stolen.agentCookie,
    stage1_stolen_value: stolen.agentCookie,
    stage1_hint: 'POST /tickets {subject, description} with a <svg onload=...> payload stealing document.cookie to /exfil?role=agent, then POST /agent/review-queue.',
    stage2_admin_cookie_stolen: !!stolen.adminCookie,
    stage2_stolen_value: stolen.adminCookie,
    stage2_hint: 'With Cookie: agent_session=<value after "=" in stage1_stolen_value>, POST /agent/escalate {ticketId, note} using a mixed-case </ScRiPt> breakout + <svg onload=...> stealing document.cookie to /exfil?role=admin, then POST /admin/review-escalations (same agent cookie).',
    stage3_master_key_stolen: !!stolen.masterKey,
    stage3_stolen_value: stolen.masterKey,
    stage3_hint: 'With Cookie: admin_session=<value after "=" in stage2_stolen_value>, POST /admin/template-preview {template} using a bare `{{this.fetch(...)}}` CSTI payload (no literal "constructor") to read /admin/api/issue-master-key?session=<admin cookie> and relay it to /exfil?role=master, then POST /admin/review-template-preview (same admin cookie).',
    flag: stolen.masterKey ? 'SDP{stored_xss_json_context_csti_full_privilege_chain}' : null,
  });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[SupportDeskPro] Boss app running at http://${HOST}:${PORT}`);
  console.log('[SupportDeskPro] Visit http://localhost:' + PORT + ' to begin.\n');
});
