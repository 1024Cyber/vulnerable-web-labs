/**
 * web-labs :: 05-idor :: Nested Resource IDOR — Medium
 *
 * ProjectHub fixed the GET endpoint — it now confirms the task really
 * belongs to the (authorized) project before returning it. But the
 * same relationship check was never copied over to the newer "add a
 * comment" endpoint on the same nested resource.
 *
 * 🚨 VULNERABLE: POST .../tasks/:taskId/comments checks project
 * ownership but never verifies task.projectId === projectId — you can
 * comment on (and read) any task through a project you own.
 *
 * DO NOT deploy this anywhere but your isolated local lab.
 */

const express = require('express');
const crypto = require('crypto');

const PORT = process.env.PORT || 13202;
const HOST = process.env.HOST || '0.0.0.0';

const VICTIM_PASSWORD = crypto.randomBytes(12).toString('hex');
const users = [{ id: 1, username: 'victim', password: VICTIM_PASSWORD }];
const projects = [{ id: 1, ownerId: 1, name: "Victim's Project" }];
const tasks = [{ id: 1, projectId: 1, title: 'Board Compensation Plan', content: 'FLAG{nested_resource_idor_medium_ok}', comments: [] }];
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
    <h1>🗂️ ProjectHub — Nested Resource IDOR (Medium)</h1>
    <p>GET /api/projects/:projectId/tasks/:taskId (fixed) and
    POST /api/projects/:projectId/tasks/:taskId/comments (adds a comment, returns the task).</p>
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

// ✅ FIXED — now confirms the task is actually a child of this project.
app.get('/api/projects/:projectId/tasks/:taskId', auth, (req, res) => {
  const projectId = Number(req.params.projectId);
  const project = projects.find((p) => p.id === projectId);
  if (!project || project.ownerId !== req.userId) return res.status(403).json({ error: 'forbidden' });

  const task = tasks.find((t) => t.id === Number(req.params.taskId) && t.projectId === projectId);
  if (!task) return res.status(404).json({ error: 'not found' });
  res.json(task);
});

// 🚨 VULNERABLE — same project-ownership check copy-pasted, but the
// task->project relationship check was never added here.
app.post('/api/projects/:projectId/tasks/:taskId/comments', auth, (req, res) => {
  const projectId = Number(req.params.projectId);
  const project = projects.find((p) => p.id === projectId);
  if (!project || project.ownerId !== req.userId) return res.status(403).json({ error: 'forbidden' });

  const task = tasks.find((t) => t.id === Number(req.params.taskId));
  if (!task) return res.status(404).json({ error: 'not found' });
  task.comments.push(String((req.body && req.body.text) || ''));
  res.json({ status: 'commented', task });
});

app.listen(PORT, HOST, () => {
  console.log(`\n[ProjectHub] Medium tier running at http://${HOST}:${PORT}`);
  console.log('[ProjectHub] Visit http://localhost:' + PORT + ' to begin.\n');
});
