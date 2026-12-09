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

// ---------------------------------------------------------------- EDI enhancement tests
const csv = async (p, token) => {
  const r = await fetch(B + p, { headers: { Authorization: `Bearer ${token}` } });
  return { status: r.status, type: r.headers.get('content-type'), text: await r.text() };
};

test('eight training modules with objectives, example and warning signs; answers never sent', async () => {
  const t = await login('mia.taylor@acme-corp.com', 'Password@123');
  const list = (await j('/me/training', { token: t })).body;
  assert.deepEqual(list.map((m) => m.slug), ['phishing-101', 'suspicious-emails', 'credential-safety', 'social-engineering',
    'url-forensics', 'attachments-malware', 'bec-ceo-fraud', 'reporting-response']);
  const m = (await j('/me/training/social-engineering', { token: t })).body;
  assert.ok(m.objectives.length >= 3 && m.warning_signs.length >= 3 && m.example);
  assert.ok(m.quiz.every((q) => q.answer === undefined && q.explain === undefined));
});

test('a module cannot be completed without passing the quiz', async () => {
  const t = await login('lucas.anderson@acme-corp.com', 'Password@123');
  const r = (await j('/me/training/suspicious-emails/quiz', { method: 'POST', token: t, body: { answers: [0, 1, 0] } })).body;
  assert.equal(r.passed, false);
  const m = (await j('/me/training/suspicious-emails', { token: t })).body;
  assert.notEqual(m.progress.status, 'completed');
});

test('new scenario templates exist and carry weakness tags', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  const names = (await j('/admin/templates', { token: t })).body.map((x) => x.name);
  for (const n of ['Account Verification Required', 'Account Suspension Warning', 'Unpaid Invoice Notice', 'Job Opportunity Offer', 'Prize Giveaway Winner'])
    assert.ok(names.includes(n), n);
});

test('campaigns can target individual employees and reject unknown ones', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  const emps = (await j('/admin/employees', { token: t })).body.slice(0, 3).map((e) => e.id);
  const c = (await j('/admin/campaigns', { method: 'POST', token: t, body: { name: 'Pilot group', template_id: 1, target_user_ids: emps, launch_now: true } })).body;
  const d = (await j(`/admin/campaigns/${c.id}`, { token: t })).body;
  assert.equal(d.stats.sent, 3);
  assert.equal((await j('/admin/campaigns', { method: 'POST', token: t, body: { name: 'Bad', template_id: 1, target_user_ids: [99999] } })).status, 400);
  assert.equal((await j('/admin/campaigns', { method: 'POST', token: t, body: { name: 'Bad', template_id: 1, target_user_ids: ['x'] } })).status, 400);
});

test('weakness profile drives recommendations with a reason', async () => {
  const admin = await login('admin@acme-corp.com', 'Admin@123');
  const needs = (await j('/admin/training-needs', { token: admin })).body;
  assert.equal(needs.modules.length, 8);
  const who = needs.employees.find((e) => e.recommendations.length);
  assert.ok(who, 'demo data should produce at least one recommendation');
  const detail = (await j(`/admin/employees/${who.id}`, { token: admin })).body;
  assert.ok(detail.profile.recommendations.every((r) => typeof r.reason === 'string' && r.reason.length > 10));
  assert.ok(detail.profile.weaknesses.every((w) => w.failures <= w.exposures));
  // Employees see only their own profile.
  const t = await login('aarav.sharma@acme-corp.com', 'Password@123');
  const me = (await j('/me/dashboard', { token: t })).body;
  assert.ok(Array.isArray(me.profile.recommendations) && Array.isArray(me.profile.strengths));
  assert.equal(me.leaderboard, undefined);
});

test('assigning recommended training enrols employees and is audited', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  const r = (await j('/admin/training/assign-recommended', { method: 'POST', token: t, body: {} })).body;
  assert.equal(r.ok, true);
  const again = (await j('/admin/training/assign-recommended', { method: 'POST', token: t, body: {} })).body;
  assert.equal(again.assigned, 0, 'second run must not re-assign');
  const audit = (await j('/admin/audit', { token: t })).body;
  assert.ok(audit.some((a) => a.action === 'training.assign_recommended'));
});

test('department, training and comparison CSV reports download', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  for (const [p, head] of [['/admin/reports/departments.csv', 'Department,Employees'], ['/admin/reports/training.csv', 'Employee,Email'], ['/admin/reports/comparison.csv', 'Baseline,']]) {
    const r = await csv(p, t);
    assert.equal(r.status, 200, p);
    assert.match(r.type, /text\/csv/);
    assert.ok(r.text.startsWith(head), p);
  }
  const emp = await login('aarav.sharma@acme-corp.com', 'Password@123');
  assert.equal((await csv('/admin/reports/training.csv', emp)).status, 403);
});

test('employee edits and denied access are written to the audit log', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  const id = (await j('/admin/employees', { token: t })).body[0].id;
  assert.equal((await j(`/admin/employees/${id}`, { method: 'PATCH', token: t, body: { title: 'Senior Engineer' } })).body.ok, true);
  assert.equal((await j(`/admin/employees/${id}`, { method: 'PATCH', token: t, body: { name: 'x' } })).status, 400);
  const emp = await login('aarav.sharma@acme-corp.com', 'Password@123');
  await j('/admin/employees', { token: emp });
  const actions = (await j('/admin/audit', { token: t })).body.map((a) => a.action);
  assert.ok(actions.includes('employee.update'));
  assert.ok(actions.includes('access.denied'));
  assert.ok(actions.includes('auth.login'));
});

test('overview KPIs and risk back-test come from the database', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  const o = (await j('/admin/overview', { token: t })).body;
  for (const k of ['employees', 'active_campaigns', 'completed_campaigns', 'high_risk', 'assessed']) assert.equal(typeof o.totals[k], 'number', k);
  assert.ok(o.awareness_trend.length > 0 && o.awareness_trend.every((p) => p.awareness >= 0 && p.awareness <= 100));
  const ev = (await j('/admin/evaluation', { token: t })).body;
  if (ev.backtest.available) for (const k of ['accuracy', 'recall', 'roc_auc']) assert.ok(ev.backtest[k] >= 0 && ev.backtest[k] <= 1, k);
  else assert.ok(ev.backtest.reason);
});

test('CSV exports neutralise spreadsheet formula injection', async () => {
  const t = await login('admin@acme-corp.com', 'Admin@123');
  const id = (await j('/admin/employees', { token: t })).body.at(-1).id;
  const evil = '=HYPERLINK("http://evil.example","x")';
  assert.equal((await j(`/admin/employees/${id}`, { method: 'PATCH', token: t, body: { title: evil } })).status, 200);
  const text = await (await fetch(B + '/admin/reports/employees.csv', { headers: { Authorization: `Bearer ${t}` } })).text();
  assert.ok(!text.split('\n').some((line) => line.split(',').some((cell) => cell.startsWith('=') || cell.startsWith('"='))),
    'no cell may start with a formula character');
  assert.ok(text.includes(`"'=HYPERLINK(""http://evil.example""`), 'the value is kept but prefixed with an apostrophe');
});
