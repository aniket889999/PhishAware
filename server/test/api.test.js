// Integration tests: boots the API against a throwaway database and exercises core flows.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const PORT = 4199;
const B = `http://127.0.0.1:${PORT}/api`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phishaware-test-'));
let proc;

const j = async (p, { token, method = 'GET', body } = {}) => {
  const r = await fetch(B + p, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const login = async (email, password) => (await j('/auth/login', { method: 'POST', body: { email, password } })).body.token;

before(async () => {
  proc = spawn(process.execPath, ['--no-warnings', 'src/index.js'], {
    cwd: path.join(import.meta.dirname, '..'),
    env: { ...process.env, API_PORT: String(PORT), DB_PATH: path.join(dir, 't.db'), NODE_ENV: 'test', ML_URL: 'http://127.0.0.1:1' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(B + '/health')).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server did not start');
});
after(() => { proc?.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

test('rejects bad credentials and unauthenticated access', async () => {
  assert.equal((await j('/auth/login', { method: 'POST', body: { email: 'admin@acme-corp.com', password: 'nope' } })).status, 401);
  assert.equal((await j('/admin/overview')).status, 401);
});

test('employees cannot reach admin APIs', async () => {
  const t = await login('aarav.sharma@acme-corp.com', 'Password@123');
  assert.equal((await j('/admin/overview', { token: t })).status, 403);
});

test('inbox hides the verdict until the user acts', async () => {
  const t = await login('aarav.sharma@acme-corp.com', 'Password@123');
  const inbox = (await j('/me/inbox', { token: t })).body;
  const phish = inbox.find((m) => m.subject.includes('direct-deposit'));
  const detail = (await j(`/me/inbox/${phish.id}`, { token: t })).body;
  assert.equal(detail.verdict, undefined);
  assert.equal(detail.red_flags, undefined);
  const rep = (await j(`/me/inbox/${phish.id}/report`, { method: 'POST', token: t, body: {} })).body;
  assert.equal(rep.verdict, 'phish');
  assert.ok(rep.email.red_flags.length > 0);
});

test('click + submit records events, assigns training, never stores typed data', async () => {
  const t = await login('liam.johnson@acme-corp.com', 'Password@123');
  const inbox = (await j('/me/inbox', { token: t })).body;
  const phish = inbox.find((m) => m.subject.includes('direct-deposit'));
  const { token } = (await j(`/me/inbox/${phish.id}`, { token: t })).body;
  assert.equal((await j(`/track/${token}/click`, { method: 'POST' })).body.phish, true);
  await j(`/track/${token}/submit`, { method: 'POST', body: { password: 'SECRET-123' } });
  const lesson = (await j(`/track/${token}/lesson`)).body;
  assert.equal(lesson.submitted, true);
  const db = fs.readFileSync(path.join(dir, 't.db')).toString('latin1') + (fs.existsSync(path.join(dir, 't.db-wal')) ? fs.readFileSync(path.join(dir, 't.db-wal')).toString('latin1') : '');
  assert.ok(!db.includes('SECRET-123'), 'typed credentials must not be persisted');
  const training = (await j('/me/training', { token: t })).body;
  assert.ok(training.some((m) => m.slug === 'credential-safety' && m.status !== null));
});

test('campaign lifecycle: create → launch → simulate → complete', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  const c = (await j('/admin/campaigns', { method: 'POST', token: t, body: { name: 'Test campaign', template_id: 1, target_department: 'Finance' } })).body;
  const l = await j(`/admin/campaigns/${c.id}/launch`, { method: 'POST', token: t });
  assert.equal(l.body.sent, 5, JSON.stringify(l));
  assert.equal((await j(`/admin/campaigns/${c.id}/launch`, { method: 'POST', token: t })).status, 400);
  await j(`/admin/campaigns/${c.id}/simulate`, { method: 'POST', token: t });
  const d = (await j(`/admin/campaigns/${c.id}`, { token: t })).body;
  assert.equal(d.stats.sent, 5);
  assert.equal((await j(`/admin/campaigns/${c.id}/complete`, { method: 'POST', token: t })).body.ok, true);
});

test('risk scores fall back to rules when ML is offline and stay in range', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  const emps = (await j('/admin/employees', { token: t })).body;
  assert.equal(emps.length, 24);
  for (const e of emps) assert.ok(e.score >= 0 && e.score <= 100);
});

test('quiz grading passes at 70%', async () => {
  const t = await login('mia.taylor@acme-corp.com', 'Password@123');
  const r = (await j('/me/training/phishing-101/quiz', { method: 'POST', token: t, body: { answers: [1, 2, 1, 0] } })).body;
  assert.equal(r.score, 75);
  assert.equal(r.passed, true);
});

test('analyzer flags an obvious phish', async () => {
  const t = await login('mia.taylor@acme-corp.com', 'Password@123');
  const r = (await j('/tools/analyze', { method: 'POST', token: t, body: { sender: 'ceo@gmail.com', subject: 'urgent', body: 'buy gift cards, keep this between us', url: 'http://1.2.3.4/x' } })).body;
  assert.ok(r.probability > 0.5);
  assert.ok(r.flags.length >= 3);
});

test('write endpoints validate input and return 400', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  assert.equal((await j('/admin/campaigns', { method: 'POST', token: t, body: { name: 'x' } })).status, 400);
  assert.equal((await j('/admin/campaigns', { method: 'POST', token: t, body: { name: 'Valid', template_id: 1, target_department: 'Nowhere' } })).status, 400);
  assert.equal((await j('/admin/employees', { method: 'POST', token: t, body: { name: 'A B', email: 'bad', department: 'IT' } })).status, 400);
  assert.equal((await j('/auth/login', { method: 'POST', body: { email: 42 } })).status, 400);
});

test('adaptive campaign assigns each employee a level-matched template', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  const a = (await j('/admin/adaptive', { token: t })).body;
  assert.equal(a.employees.length, 24);
  assert.equal(Object.values(a.distribution).reduce((x, y) => x + y, 0), 24);
  const c = (await j('/admin/campaigns', { method: 'POST', token: t, body: { name: 'Adaptive T', template_id: 1, adaptive: true } })).body;
  assert.equal((await j(`/admin/campaigns/${c.id}/launch`, { method: 'POST', token: t })).body.sent, 24);
  const d = (await j(`/admin/campaigns/${c.id}`, { token: t })).body;
  const want = { Beginner: 1, Intermediate: 2, Advanced: 3 };
  for (const r of d.recipients) assert.equal(r.difficulty, want[r.sim_level]);
  assert.ok(d.levels.length >= 1);
});

test('spear-phishing placeholders are personalised per recipient', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  const spear = (await j('/admin/templates', { token: t })).body.find((x) => x.subject.includes('{{'));
  const c = (await j('/admin/campaigns', { method: 'POST', token: t, body: { name: 'Spear T', template_id: spear.id, target_department: 'Finance', launch_now: true } })).body;
  assert.equal(c.status, 'active');
  const emp = (await j('/admin/employees', { token: t })).body.find((x) => x.department === 'Finance');
  const et = await login(emp.email, 'Password@123');
  const inbox = (await j('/me/inbox', { token: et })).body;
  assert.ok(inbox.every((m) => !m.subject.includes('{{') && !m.preview.includes('{{')));
});

test('pre/post comparison uses a matched cohort and reports improvement', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  const c = (await j('/admin/comparison', { token: t })).body;
  assert.equal(c.cohort_size, 24);
  const click = c.metrics.find((m) => m.key === 'click_rate');
  assert.ok(click.after < click.before, 'click rate should fall after training');
  assert.equal(c.employees.length, 24);
});

test('department analytics and evaluation dashboard respond', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  const d = (await j('/admin/analytics/departments', { token: t })).body;
  assert.equal(d.departments.length, 6);
  assert.equal(d.highest_risk.department, d.departments[0].department);
  assert.ok(d.months.length >= 4);
  const ev = (await j('/admin/evaluation', { token: t })).body;
  assert.ok(ev.security.length >= 8);
  assert.ok(ev.platform.simulations > 0);
});

test('employee dashboard exposes awareness score, history and simulation level', async () => {
  const t = await login('mia.taylor@acme-corp.com', 'Password@123');
  const d = (await j('/me/dashboard', { token: t })).body;
  assert.ok(['Beginner', 'Intermediate', 'Advanced'].includes(d.simulation.level));
  assert.ok(d.awareness_history.length >= 4);
  for (const p of d.awareness_history) assert.equal(p.awareness + p.risk, 100);
});
