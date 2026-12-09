// Research and analytics endpoints: adaptive levels, pre/post training comparison,
// department analytics and the project evaluation dashboard. Admin only.
import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { all, get } from '../db.js';
import { requireAuth, requireRole, SECRET_SOURCE } from '../lib/auth.js';
import { scoreUsers, getMlMetrics, getMlStatus } from '../lib/risk.js';
import { pct } from '../lib/stats.js';
import { recommendLevels, LEVELS } from '../lib/adaptive.js';

const r = Router();
r.use(requireAuth, requireRole('admin'));

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const outcome = (e) => (!e ? null : e.submitted_at ? 'Submitted data' : e.clicked_at ? 'Clicked' : e.reported_at ? 'Reported' : e.opened_at ? 'Opened, no action' : 'Ignored');

// ---------- Adaptive simulation ----------
r.get('/adaptive', (_req, res) => {
  const users = all("SELECT id, name, department FROM users WHERE role='employee' ORDER BY name");
  const rec = recommendLevels(users.map((u) => u.id));
  const rows = users.map((u) => ({ ...u, ...rec.get(u.id) }));
  const distribution = Object.fromEntries(Object.keys(LEVELS).map((l) => [l, rows.filter((x) => x.level === l).length]));
  const pools = Object.fromEntries(Object.entries(LEVELS).map(([l, v]) => [l, {
    ...v, templates: all('SELECT id, name, category FROM templates WHERE is_phish=1 AND difficulty=? ORDER BY id', v.difficulty),
  }]));
  res.json({ levels: pools, distribution, employees: rows });
});

// ---------- Pre/post training comparison ----------
// Compares the same employees (matched cohort) across two organisation-wide campaigns.
export async function comparison(beforeId, afterId) {
  const camps = all(`SELECT c.id, c.name, c.launched_at, c.completed_at, t.name template, t.difficulty FROM campaigns c JOIN templates t ON t.id=c.template_id
                     WHERE c.target_department IS NULL AND c.status='completed' AND c.adaptive=0 ORDER BY c.launched_at`);
  if (camps.length < 2) return { available: camps, error: 'Need at least two completed organisation-wide campaigns.' };
  const before = camps.find((c) => c.id === beforeId) || camps[0];
  const after = camps.find((c) => c.id === afterId) || camps[camps.length - 1];
  const emails = (cid) => new Map(all('SELECT * FROM emails WHERE campaign_id=?', cid).map((e) => [e.user_id, e]));
  const eb = emails(before.id);
  const ea = emails(after.id);
  const cohort = [...eb.keys()].filter((id) => ea.has(id));
  const users = new Map(all("SELECT id, name, department FROM users WHERE role='employee'").map((u) => [u.id, u]));
  const trainedBy = (at) => new Set(all("SELECT DISTINCT user_id FROM progress WHERE status='completed' AND completed_at <= ?", at).map((x) => x.user_id));
  const [rb, ra] = await Promise.all([
    scoreUsers(cohort, before.completed_at || before.launched_at),
    scoreUsers(cohort, after.completed_at || after.launched_at),
  ]);
  const riskB = new Map(rb.map((s) => [s.id, s.score]));
  const riskA = new Map(ra.map((s) => [s.id, s.score]));
  const tB = trainedBy(before.launched_at);
  const tA = trainedBy(after.launched_at);

  const side = (c, map, risk, trained) => {
    const es = cohort.map((id) => map.get(id));
    const n = es.length;
    const count = (f) => es.filter(f).length;
    return {
      id: c.id, name: c.name, date: c.launched_at.slice(0, 10), template: c.template, difficulty: c.difficulty, n,
      click_rate: pct(count((e) => e.clicked_at), n), report_rate: pct(count((e) => e.reported_at), n),
      submit_rate: pct(count((e) => e.submitted_at), n), open_rate: pct(count((e) => e.opened_at), n),
      training_completion: pct(cohort.filter((id) => trained.has(id)).length, n),
      avg_risk: avg(cohort.map((id) => risk.get(id))),
    };
  };
  const b = side(before, eb, riskB, tB);
  const a = side(after, ea, riskA, tA);
  const metrics = [
    { key: 'click_rate', label: 'Click rate', unit: '%', better: 'lower' },
    { key: 'report_rate', label: 'Reporting rate', unit: '%', better: 'higher' },
    { key: 'submit_rate', label: 'Credential submission rate', unit: '%', better: 'lower' },
    { key: 'training_completion', label: 'Training completion', unit: '%', better: 'higher' },
    { key: 'avg_risk', label: 'Average risk score', unit: '', better: 'lower' },
  ].map((m) => {
    const delta = +(a[m.key] - b[m.key]).toFixed(1);
    return { ...m, before: b[m.key], after: a[m.key], delta, improved: m.better === 'lower' ? delta < 0 : delta > 0,
      relative: b[m.key] ? +((delta / b[m.key]) * 100).toFixed(1) : null };
  });

  // Effect of training within the "after" campaign: trained vs not-yet-trained employees.
  const group = (ids) => ({ n: ids.length, click_rate: pct(ids.filter((id) => ea.get(id).clicked_at).length, ids.length),
    report_rate: pct(ids.filter((id) => ea.get(id).reported_at).length, ids.length) });
  const trained_vs_untrained = { trained: group(cohort.filter((id) => tA.has(id))), untrained: group(cohort.filter((id) => !tA.has(id))) };

  const employees = cohort.map((id) => {
    const u = users.get(id);
    return { id, name: u.name, department: u.department, before: outcome(eb.get(id)), after: outcome(ea.get(id)),
      risk_before: riskB.get(id), risk_after: riskA.get(id), trained: tA.has(id) };
  }).sort((x, y) => (x.risk_after - x.risk_before) - (y.risk_after - y.risk_before));

  const deptMap = {};
  for (const id of cohort) {
    const d = (deptMap[users.get(id).department] ||= { department: users.get(id).department, n: 0, cb: 0, ca: 0, rb: 0, ra: 0 });
    d.n++; d.cb += eb.get(id).clicked_at ? 1 : 0; d.ca += ea.get(id).clicked_at ? 1 : 0;
    d.rb += eb.get(id).reported_at ? 1 : 0; d.ra += ea.get(id).reported_at ? 1 : 0;
  }
  const departments = Object.values(deptMap).map((d) => ({ department: d.department, n: d.n,
    click_before: pct(d.cb, d.n), click_after: pct(d.ca, d.n), report_before: pct(d.rb, d.n), report_after: pct(d.ra, d.n) }))
    .sort((x, y) => x.department.localeCompare(y.department));

  return { available: camps.map((c) => ({ id: c.id, name: c.name, date: c.launched_at.slice(0, 10) })),
    before: b, after: a, cohort_size: cohort.length, metrics, trained_vs_untrained, employees, departments,
    sample_data: true };
}

r.get('/comparison', async (req, res) => {
  res.json(await comparison(Number(req.query.before) || null, Number(req.query.after) || null));
});

r.get('/reports/comparison.csv', async (req, res) => {
  const c = await comparison(Number(req.query.before) || null, Number(req.query.after) || null);
  if (!c.metrics) return res.status(400).json({ error: c.error });
  const q = (v) => { let s = v == null ? '' : String(v); if (typeof v !== 'number' && /^[=+\-@]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [`Baseline,${q(c.before.name)} (${c.before.date})`, `Follow-up,${q(c.after.name)} (${c.after.date})`, `Matched cohort,${c.cohort_size}`, '',
    'Metric,Before,After,Change', ...c.metrics.map((m) => [m.label, m.before, m.after, m.delta].map(q).join(',')), '',
    'Employee,Department,Before outcome,After outcome,Risk before,Risk after,Trained before follow-up',
    ...c.employees.map((e) => [e.name, e.department, e.before, e.after, e.risk_before, e.risk_after, e.trained ? 'yes' : 'no'].map(q).join(','))];
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="phishaware-pre-post-comparison.csv"');
  res.send(lines.join('\n'));
});

// ---------- Department analytics ----------
r.get('/analytics/departments', async (_req, res) => {
  const users = all("SELECT id, department FROM users WHERE role='employee'");
  const scores = new Map((await scoreUsers()).map((s) => [s.id, s]));
  const byDept = {};
  for (const u of users) (byDept[u.department] ||= []).push(u.id);
  const departments = Object.entries(byDept).map(([department, ids]) => {
    const ph = '(' + ids.map(() => '?').join(',') + ')';
    const f = get(`SELECT COUNT(*) sent, SUM(clicked_at IS NOT NULL) c, SUM(reported_at IS NOT NULL) r, SUM(submitted_at IS NOT NULL) s
                   FROM emails WHERE is_phish=1 AND user_id IN ${ph}`, ...ids);
    const t = get(`SELECT COUNT(*) a, SUM(status='completed') c FROM progress WHERE user_id IN ${ph}`, ...ids);
    const assessed = ids.map((id) => scores.get(id)).filter((s) => s.level !== 'Unassessed');
    return { department, employees: ids.length, sent: f.sent,
      click_rate: pct(f.c, f.sent), report_rate: pct(f.r, f.sent), submit_rate: pct(f.s, f.sent),
      training_completion: pct(t.c, t.a), training_assigned: t.a, training_completed: t.c || 0,
      avg_risk: avg(assessed.map((s) => s.score)),
      high_risk: assessed.filter((s) => s.level === 'High' || s.level === 'Critical').length };
  }).sort((a, b) => b.avg_risk - a.avg_risk);

  const monthly = all(`SELECT u.department, strftime('%Y-%m', e.sent_at) month, COUNT(*) sent,
                       SUM(e.clicked_at IS NOT NULL) clicked, SUM(e.reported_at IS NOT NULL) reported
                       FROM emails e JOIN users u ON u.id=e.user_id WHERE e.is_phish=1 GROUP BY u.department, month ORDER BY month`)
    .map((m) => ({ ...m, click_rate: pct(m.clicked, m.sent), report_rate: pct(m.reported, m.sent) }));
  const months = [...new Set(monthly.map((m) => m.month))];
  res.json({ departments, highest_risk: departments[0] || null, months, monthly });
});

// ---------- Project evaluation / research dashboard ----------
function readJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}

// Parses node:test JUnit output (written by `npm test`) into a summary.
function testResults() {
  const file = path.join(ROOT, 'server', 'data', 'test-results.xml');
  let xml;
  try { xml = fs.readFileSync(file, 'utf8'); } catch { return null; }
  const cases = [...xml.matchAll(/<testcase\s+name="([^"]*)"[^>]*?time="([\d.]+)"[^>]*?(\/>|>([\s\S]*?)<\/testcase>)/g)].map((m) => ({
    name: m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'"),
    ms: Math.round(Number(m[2]) * 1000),
    passed: !/<failure/.test(m[4] || '') && !/<skipped/.test(m[4] || ''),
  }));
  return { ran_at: fs.statSync(file).mtime.toISOString(), total: cases.length, passed: cases.filter((c) => c.passed).length, cases };
}

// ---------- Risk model back-test (predicted vs observed) ----------
// Score every employee as of the moment before the last two completed campaigns were sent, then
// compare that prediction with what they actually did in those two campaigns. This is the same
// target the model was trained on ("clicks at least one of the next 2 simulations"). Only shown
// when there is enough labelled history; on the demo database the behaviour is simulated.
export async function backtest() {
  const camps = all("SELECT id, name, launched_at FROM campaigns WHERE status='completed' AND launched_at IS NOT NULL ORDER BY launched_at DESC LIMIT 2");
  if (camps.length < 2) return { available: false, reason: 'Needs at least 2 completed campaigns after some history.' };
  const cut = new Date(new Date(camps[1].launched_at).getTime() - 1).toISOString();
  const scores = (await scoreUsers(null, cut)).filter((x) => x.features.n_phish > 0);
  const ids = camps.map((c) => c.id);
  const outcome = new Map(all(`SELECT user_id, MAX(clicked_at IS NOT NULL) clicked FROM emails WHERE is_phish=1 AND campaign_id IN (${ids.join(',')}) GROUP BY user_id`)
    .map((r) => [r.user_id, r.clicked]));
  const rows = scores.filter((x) => outcome.has(x.id)).map((x) => ({ p: x.score / 100, y: outcome.get(x.id), level: x.level }));
  const pos = rows.filter((r) => r.y).length;
  if (rows.length < 10 || !pos || pos === rows.length)
    return { available: false, reason: `Not enough labelled outcomes (${rows.length} employees, ${pos} clicked).` };
  // ROC-AUC via the rank-sum (Mann–Whitney) formula; ties count half.
  const P = rows.filter((r) => r.y), N = rows.filter((r) => !r.y);
  let wins = 0;
  for (const a of P) for (const b of N) wins += a.p > b.p ? 1 : a.p === b.p ? 0.5 : 0;
  const tp = P.filter((r) => r.p >= 0.5).length, fp = N.filter((r) => r.p >= 0.5).length;
  const levels = ['Low', 'Medium', 'High', 'Critical'].map((level) => {
    const g = rows.filter((r) => r.level === level);
    return { level, employees: g.length, predicted: g.length ? Math.round(100 * g.reduce((a, b) => a + b.p, 0) / g.length) : null,
      observed: g.length ? Math.round(100 * g.filter((r) => r.y).length / g.length) : null };
  });
  return {
    available: true,
    data: 'Demo database: employee behaviour was generated by the seed script, not observed from real people.',
    cutoff: cut.slice(0, 10), outcome_campaigns: camps.map((c) => c.name).reverse(),
    n: rows.length, positives: pos,
    roc_auc: +(wins / (P.length * N.length)).toFixed(3),
    accuracy: +((tp + N.length - fp) / rows.length).toFixed(3),
    precision: tp + fp ? +(tp / (tp + fp)).toFixed(3) : null,
    recall: +(tp / P.length).toFixed(3),
    confusion: { tn: N.length - fp, fp, fn: P.length - tp, tp },
    levels,
  };
}

r.get('/evaluation', async (_req, res) => {
  const ml = (await getMlMetrics()) || readJson(path.join(ROOT, 'ml', 'models', 'metrics.json'));
  const cmp = await comparison(null, null);
  const platform = {
    employees: get("SELECT COUNT(*) n FROM users WHERE role='employee'").n,
    departments: get("SELECT COUNT(DISTINCT department) n FROM users WHERE role='employee'").n,
    campaigns: get('SELECT COUNT(*) n FROM campaigns').n,
    simulations: get('SELECT COUNT(*) n FROM emails WHERE is_phish=1').n,
    events: get('SELECT COUNT(*) n FROM events').n,
    templates: get('SELECT COUNT(*) n FROM templates WHERE is_phish=1').n,
    modules: get('SELECT COUNT(*) n FROM modules').n,
  };
  res.json({
    ml, ml_engine: getMlStatus() ? 'online' : 'offline (rule-based fallback active)',
    platform,
    comparison: cmp.metrics ? { before: cmp.before, after: cmp.after, metrics: cmp.metrics, cohort_size: cmp.cohort_size } : null,
    backtest: await backtest(),
    tests: testResults(),
    security: [
      { control: 'JWT signing secret', status: SECRET_SOURCE === 'environment' ? 'ok' : 'warn', detail: `Loaded from ${SECRET_SOURCE}; HS256 only, 12-hour expiry` },
      { control: 'Password storage', status: 'ok', detail: 'bcrypt (cost 10); simulated login pages never transmit typed input' },
      { control: 'Role-based access control', status: 'ok', detail: 'Admin routes require the admin role; forbidden attempts are logged' },
      { control: 'Input validation', status: 'ok', detail: 'Schema validation on every write endpoint (type, length, enum, pattern)' },
      { control: 'CORS', status: 'ok', detail: `Allow-list: ${(process.env.CORS_ORIGIN || 'http://localhost:5173')}` },
      { control: 'Rate limiting', status: 'ok', detail: 'Login limited to 50 attempts per 15 minutes per IP' },
      { control: 'Security headers', status: 'ok', detail: 'helmet with a strict Content-Security-Policy, frame-ancestors none' },
      { control: 'Audit and error logging', status: 'ok', detail: 'Audit log for admin and auth actions; request ids on every error' },
      { control: 'Environment', status: process.env.NODE_ENV === 'production' ? 'ok' : 'info', detail: `NODE_ENV=${process.env.NODE_ENV || 'development'}` },
    ],
  });
});

export default r;
