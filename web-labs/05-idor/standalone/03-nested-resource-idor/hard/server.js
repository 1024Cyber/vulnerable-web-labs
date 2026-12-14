/**
 * web-labs :: 05-idor :: Nested Resource IDOR — Hard
 *
 * ProjectHub's relationship check is now correct in every ordinary
 * path. Someone later added a `?format=debug` shortcut for QA to get
 * compact output while testing — and pasted it above the real
 * authorization logic instead of below it.
 *
 * 🚨 VULNERABLE: the `format=debug` branch returns the raw task by id
 * alone, before the project-ownership and task-relationship checks
 * ever run.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13203;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
const projects = [{ id: 1, ownerId: 1, name: "Victim's Project" }];
const tasks = [{ id: 1, projectId: 1, title: 'Board Compensation Plan', content: 'FLAG{nested_resource_idor_hard_ok}' }];
let nextUserId = 2;
let nextProjectId = 2;
const tokens = {};

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const t = header.startsWith('Bearer ') ? header.slice(7) : null;
  const userId = t && tokens[t];
  if (!userId) return res.status(401).json({ error: 'missing or invalid token' });
  req.userId = userId;
  next();
}

app.get('/', (req, res) => {
  res.type('html').send(`<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:700px;margin:40px auto">
    <h1>🗂️ ProjectHub — Nested Resource IDOR (Hard)</h1>
    <p>GET /api/projects/:projectId/tasks/:taskId — supports <code>?format=debug</code> for compact QA output.</p>
  </body></html>`);
});

app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  if (users.some((u) => u.username === username)) return res.status(409).json({ error: 'username taken' });
  const id = nextUserId++;
  users.push({ id, username, password });
  const projectId = nextProjectId++;
  projects.push({ id: projectId, ownerId: id, name: `${username}'s Project` });
  res.json({ status: 'registered', id, projectId });
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = users.find((u) => u.username === username && u.password === password);
  if (!user) return res.status(401).json({ error: 'invalid credentials' });
  const token = crypto.randomBytes(16).toString('hex');
  tokens[token] = user.id;
  res.json({ status: 'ok', token, userId: user.id });
});

app.get('/api/projects/:projectId/tasks/:taskId', auth, (req, res) => {
  const taskId = Number(req.params.taskId);
  const projectId = Number(req.params.projectId);

  // 🚨 VULNERABLE — added later for QA's convenience, pasted above the
  // real checks below instead of after them. Still requires a valid
  // token (via `auth`), but skips project ownership AND the task-
  // relationship check entirely.
  if (req.query.format === 'debug') {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return res.status(404).json({ error: 'not found' });
    return res.json(task);
  }

  const project = projects.find((p) => p.id === projectId);
  if (!project || project.ownerId !== req.userId) return res.status(403).json({ error: 'forbidden' });
  const task = tasks.find((t) => t.id === taskId && t.projectId === projectId);
  if (!task) return res.status(404).json({ error: 'not found' });
  res.json(task);
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ProjectHub] Hard tier running at http://${HOST}:${PORT}`);
  console.log('[ProjectHub] Visit http://localhost:' + PORT + ' to begin.\n');
});
