import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { all, get, run, parseJson } from '../db.js';
import { requireAuth, requireRole } from '../lib/auth.js';
import { scoreUsers, getMlStatus, riskHistory } from '../lib/risk.js';
import { funnel, campaignStats, trend, trainingSummary, medianMinutes, pct } from '../lib/stats.js';
import { launchCampaign, simulateResponses, assignTraining, audit, campaignTargets } from '../lib/sim.js';
import { validate, EMAIL_RE } from '../lib/validate.js';
import { recommendLevels } from '../lib/adaptive.js';
import { profilesFor, profileFor } from '../lib/profile.js';

const r = Router();
r.use(requireAuth, requireRole('admin'));

const INDUSTRY_BASELINE_PPP = 33.2; // vendor-reported untrained baseline (KnowBe4 PIB 2026)

const levelCounts = (ids) => {
  const out = { Beginner: 0, Intermediate: 0, Advanced: 0 };
  for (const v of recommendLevels(ids).values()) out[v.level]++;
  return out;
};

const tplOut = (t) => t && { ...t, red_flags: parseJson(t.red_flags, []) };

r.get('/overview', async (_req, res) => {
  const scores = await scoreUsers();
  const assessed = scores.filter((s) => s.level !== 'Unassessed');
  const users = new Map(all("SELECT id, name, department, title FROM users WHERE role='employee'").map((u) => [u.id, u]));
  const depts = {};
  for (const s of scores) {
    const u = users.get(s.id);
    (depts[u.department] ||= []).push(s);
  }
  const deptRows = Object.entries(depts).map(([dept, list]) => {
    const f = funnel(`e.user_id IN (SELECT id FROM users WHERE department = ?)`, dept);
    const assessedHere = list.filter((x) => x.level !== 'Unassessed');
    const lv = { Low: 0, Medium: 0, High: 0, Critical: 0, Unassessed: 0 };
    list.forEach((x) => lv[x.level]++);
    const avg = assessedHere.length ? Math.round(assessedHere.reduce((a, b) => a + b.score, 0) / assessedHere.length) : null;
    return { department: dept, employees: list.length, avg_risk: avg, avg_awareness: avg == null ? null : 100 - avg,
      click_rate: f.click_rate, report_rate: f.report_rate, ...lv };
  }).sort((a, b) => (b.avg_risk ?? -1) - (a.avg_risk ?? -1));

  const levels = { Low: 0, Medium: 0, High: 0, Critical: 0 };
  assessed.forEach((s) => levels[s.level]++);
  const t = trend();
  // Average awareness (100 − risk) of the whole workforce one week after each campaign, from point-in-time snapshots.
  const now = new Date().toISOString();
  const awarenessTrend = [];
  for (const c of all("SELECT name, launched_at FROM campaigns WHERE launched_at IS NOT NULL AND adaptive=0 ORDER BY launched_at")) {
    const week = new Date(new Date(c.launched_at).getTime() + 7 * 86400000).toISOString();
    const snap = (await scoreUsers(null, week < now ? week : now)).filter((x) => x.level !== 'Unassessed');
    if (snap.length) awarenessTrend.push({ name: c.name, date: c.launched_at.slice(0, 10), awareness: 100 - Math.round(snap.reduce((a, b) => a + b.score, 0) / snap.length), assessed: snap.length });
  }
  const first = t[0]?.click_rate ?? 0;
  const last = t[t.length - 1]?.click_rate ?? 0;

  res.json({
    totals: {
      employees: users.size,
      active_campaigns: get("SELECT COUNT(*) n FROM campaigns WHERE status='active'").n,
      completed_campaigns: get("SELECT COUNT(*) n FROM campaigns WHERE status='completed'").n,
      assessed: assessed.length,
      high_risk: assessed.filter((x) => x.level === 'High' || x.level === 'Critical').length,
      campaigns: get('SELECT COUNT(*) n FROM campaigns').n,
      simulations_sent: get('SELECT COUNT(*) n FROM emails WHERE is_phish=1').n,
    },
    funnel: funnel(),
    median_report_min: medianMinutes(),
    baseline_ppp: INDUSTRY_BASELINE_PPP,
    improvement: first ? +(((first - last) / first) * 100).toFixed(1) : 0,
    avg_risk: assessed.length ? Math.round(assessed.reduce((a, b) => a + b.score, 0) / assessed.length) : 0,
    avg_awareness: assessed.length ? 100 - Math.round(assessed.reduce((a, b) => a + b.score, 0) / assessed.length) : null,
    awareness_trend: awarenessTrend,
    risk_levels: levels,
    trend: t,
    departments: deptRows,
    top_risk: [...assessed].sort((a, b) => b.score - a.score).slice(0, 6).map((s) => ({ ...users.get(s.id), score: s.score, level: s.level })),
    training: trainingSummary(),
    recent: all(`SELECT ev.type, ev.created_at, u.name, u.department, c.name campaign FROM events ev
                 JOIN users u ON u.id=ev.user_id LEFT JOIN campaigns c ON c.id=ev.campaign_id
                 WHERE ev.type IN ('clicked','submitted','reported') ORDER BY ev.created_at DESC LIMIT 12`),
    ml_engine: getMlStatus() ? 'online' : 'fallback',
  });
});

// ---------- Campaigns ----------
r.get('/campaigns', (_req, res) => {
  const rows = all(`SELECT c.*, t.name template_name, t.category, t.difficulty FROM campaigns c JOIN templates t ON t.id=c.template_id ORDER BY c.created_at DESC`);
  res.json(rows.map((c) => ({ ...c, stats: campaignStats(c.id) })));
});

r.post('/campaigns', (req, res) => {
  const { name, description, template_id, target_department, target_user_ids, auto_assign_training, adaptive, launch_now } = validate(req.body, {
    name: { type: 'string', required: true, min: 3, max: 120, label: 'Campaign name' },
    description: { type: 'string', max: 1000 },
    template_id: { type: 'int', required: true, min: 1, label: 'Template' },
    target_department: { type: 'string', max: 80 },
    target_user_ids: { type: 'array', of: 'int', max: 1000, label: 'Selected employees' },
    auto_assign_training: { type: 'bool', default: true },
    adaptive: { type: 'bool', default: false },
    launch_now: { type: 'bool', default: false },
  });
  if (target_department && !get("SELECT 1 FROM users WHERE role='employee' AND department=?", target_department))
    return res.status(400).json({ error: 'Unknown department' });
  if (!get('SELECT id FROM templates WHERE id=? AND is_phish=1', template_id)) return res.status(400).json({ error: 'Unknown phishing template' });
  const ids = [...new Set(target_user_ids || [])];
  if (ids.length && get(`SELECT COUNT(*) n FROM users WHERE role='employee' AND id IN (${ids.map(() => '?').join(',')})`, ...ids).n !== ids.length)
    return res.status(400).json({ error: 'Selected employees not found' });
  const out = run(`INSERT INTO campaigns (name, description, template_id, target_department, target_user_ids, auto_assign_training, adaptive, created_by) VALUES (?,?,?,?,?,?,?,?)`,
    name, description || null, template_id, ids.length ? null : target_department || null, ids.length ? JSON.stringify(ids) : null,
    auto_assign_training ? 1 : 0, adaptive ? 1 : 0, req.user.id);
  const id = Number(out.lastInsertRowid);
  audit(req.user.id, 'campaign.create', { id, name, audience: ids.length ? `${ids.length} selected employees` : target_department || 'all employees', adaptive: !!adaptive });
  if (launch_now) {
    try { launchCampaign(id); audit(req.user.id, 'campaign.launch', { id }); } catch (e) { return res.status(400).json({ error: e.message }); }
  }
  res.status(201).json(get('SELECT * FROM campaigns WHERE id=?', id));
});

r.get('/campaigns/:id', (req, res) => {
  const c = get(`SELECT c.*, u.name created_by_name FROM campaigns c LEFT JOIN users u ON u.id=c.created_by WHERE c.id=?`, req.params.id);
  if (!c) return res.status(404).json({ error: 'Not found' });
  const recipients = all(`SELECT e.id, e.sent_at, e.opened_at, e.clicked_at, e.submitted_at, e.reported_at, e.sim_level, t.name template, t.difficulty,
                          u.id user_id, u.name, u.email, u.department
                          FROM emails e JOIN users u ON u.id=e.user_id JOIN templates t ON t.id=e.template_id WHERE e.campaign_id=? ORDER BY u.name`, c.id);
  const timeline = all(`SELECT type, strftime('%Y-%m-%dT%H:00', created_at) hour, COUNT(*) n FROM events WHERE campaign_id=? AND type IN ('opened','clicked','submitted','reported')
                        GROUP BY type, hour ORDER BY hour`, c.id);
  const depts = all(`SELECT u.department, COUNT(*) sent, SUM(e.clicked_at IS NOT NULL) clicked, SUM(e.reported_at IS NOT NULL) reported
                     FROM emails e JOIN users u ON u.id=e.user_id WHERE e.campaign_id=? GROUP BY u.department`, c.id)
    .map((d) => ({ ...d, click_rate: pct(d.clicked, d.sent), report_rate: pct(d.reported, d.sent) }));
  res.json({
    ...c,
    template: tplOut(get('SELECT * FROM templates WHERE id=?', c.template_id)),
    target_count: c.status === 'draft' ? campaignTargets(c).length : recipients.length,
    stats: campaignStats(c.id), recipients, timeline, departments: depts,
    levels: c.adaptive ? all(`SELECT sim_level level, COUNT(*) sent, SUM(clicked_at IS NOT NULL) clicked, SUM(reported_at IS NOT NULL) reported
                              FROM emails WHERE campaign_id=? GROUP BY sim_level ORDER BY MIN(template_id)`, c.id)
      .map((l) => ({ ...l, click_rate: pct(l.clicked, l.sent), report_rate: pct(l.reported, l.sent) })) : null,
    preview_levels: c.adaptive && c.status === 'draft' ? levelCounts(campaignTargets(c).map((t) => t.id)) : null,
  });
});

r.post('/campaigns/:id/launch', (req, res) => {
  try { const n = launchCampaign(Number(req.params.id)); audit(req.user.id, 'campaign.launch', { id: req.params.id }); res.json({ ok: true, sent: n }); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

r.post('/campaigns/:id/complete', (req, res) => {
  const c = get('SELECT status FROM campaigns WHERE id=?', req.params.id);
  if (c?.status !== 'active') return res.status(400).json({ error: 'Only active campaigns can be completed' });
  run("UPDATE campaigns SET status='completed', completed_at=datetime('now') WHERE id=?", req.params.id);
  audit(req.user.id, 'campaign.complete', { id: req.params.id });
  res.json({ ok: true });
});

r.post('/campaigns/:id/simulate', (req, res) => {
  try { res.json({ ok: true, simulated: simulateResponses(Number(req.params.id)) }); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

r.delete('/campaigns/:id', (req, res) => {
  run('DELETE FROM events WHERE campaign_id=?', req.params.id);
  run('DELETE FROM emails WHERE campaign_id=?', req.params.id);
  run('DELETE FROM campaigns WHERE id=?', req.params.id);
  audit(req.user.id, 'campaign.delete', { id: req.params.id });
  res.json({ ok: true });
});

// ---------- Templates ----------
r.get('/templates', (_req, res) => {
  res.json(all(`SELECT t.*, (SELECT COUNT(*) FROM emails e WHERE e.template_id=t.id) uses,
                (SELECT ROUND(100.0*SUM(clicked_at IS NOT NULL)/COUNT(*),1) FROM emails e WHERE e.template_id=t.id) click_rate
                FROM templates t ORDER BY t.is_phish DESC, t.difficulty`).map(tplOut));
});

r.post('/templates', (req, res) => {
  const t = validate(req.body, {
    name: { type: 'string', required: true, max: 120 },
    category: { type: 'string', required: true, enum: ['Credential Harvesting', 'Business Email Compromise', 'Malicious Link', 'Malicious Attachment', 'Spear Phishing', 'Legitimate'] },
    difficulty: { type: 'int', min: 1, max: 3, default: 2 },
    is_phish: { type: 'bool', default: true },
    sender_name: { type: 'string', required: true, max: 120 },
    sender_email: { type: 'string', required: true, max: 254, pattern: EMAIL_RE, label: 'Sender email' },
    subject: { type: 'string', required: true, max: 200 },
    body: { type: 'string', required: true, max: 5000 },
    link_text: { type: 'string', max: 120 },
    display_url: { type: 'string', max: 300 },
    landing_type: { type: 'string', enum: ['click', 'credential', 'attachment', 'none'], default: 'click' },
    red_flags: { type: 'array', max: 12, default: [] },
  });
  t.red_flags = t.red_flags.filter((f) => f && typeof f.label === 'string').map((f) => ({ label: f.label.slice(0, 80), detail: String(f.detail || '').slice(0, 300) }));
  const out = run(`INSERT INTO templates (name,category,difficulty,is_phish,sender_name,sender_email,subject,body,link_text,display_url,landing_type,red_flags)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    t.name, t.category, t.difficulty, t.is_phish ? 1 : 0, t.sender_name, t.sender_email, t.subject, t.body,
    t.link_text || null, t.display_url || null, t.landing_type || 'click', JSON.stringify(t.red_flags || []));
  audit(req.user.id, 'template.create', { name: t.name });
  res.status(201).json(tplOut(get('SELECT * FROM templates WHERE id=?', out.lastInsertRowid)));
});

// ---------- Employees ----------
r.get('/employees', async (_req, res) => {
  const scores = new Map((await scoreUsers()).map((s) => [s.id, s]));
  const rows = all("SELECT id, name, email, department, title, created_at FROM users WHERE role='employee' ORDER BY name");
  const sim = recommendLevels(rows.map((u) => u.id));
  res.json(rows.map((u) => {
    const s = scores.get(u.id);
    return { ...u, score: s.score, level: s.level, counts: s.counts, features: s.features, sim_level: sim.get(u.id).level };
  }));
});

r.get('/employees/:id', async (req, res) => {
  const u = get("SELECT id, name, email, department, title, created_at FROM users WHERE id=? AND role='employee'", req.params.id);
  if (!u) return res.status(404).json({ error: 'Not found' });
  const [s] = await scoreUsers([u.id]);
  res.json({
    ...u, risk: s, simulation: recommendLevels([u.id]).get(u.id), risk_history: await riskHistory(u.id), profile: profileFor(u.id),
    history: all(`SELECT e.id, e.sim_level, e.sent_at, e.opened_at, e.clicked_at, e.submitted_at, e.reported_at, c.name campaign, t.name template, t.category
                  FROM emails e JOIN templates t ON t.id=e.template_id LEFT JOIN campaigns c ON c.id=e.campaign_id
                  WHERE e.user_id=? AND e.is_phish=1 ORDER BY e.sent_at DESC`, u.id),
    training: all(`SELECT m.slug, m.title, p.status, p.score, p.assigned_reason, p.assigned_at, p.completed_at FROM progress p JOIN modules m ON m.id=p.module_id WHERE p.user_id=? ORDER BY p.assigned_at DESC`, u.id),
  });
});

r.patch('/employees/:id', (req, res) => {
  const u = get("SELECT id, name, department, title FROM users WHERE id=? AND role='employee'", req.params.id);
  if (!u) return res.status(404).json({ error: 'Employee not found' });
  const body = validate(req.body, {
    name: { type: 'string', min: 2, max: 100, label: 'Name' },
    department: { type: 'string', min: 1, max: 80, label: 'Department' },
    title: { type: 'string', max: 100, label: 'Job title' },
  });
  const next = { name: body.name ?? u.name, department: body.department ?? u.department, title: body.title ?? u.title };
  run('UPDATE users SET name=?, department=?, title=? WHERE id=?', next.name, next.department, next.title || null, u.id);
  const changed = Object.keys(next).filter((k) => (next[k] || null) !== (u[k] || null));
  audit(req.user.id, 'employee.update', { id: u.id, changed });
  res.json({ ok: true, changed });
});

r.post('/employees', (req, res) => {
  const { name, email, department, title, password } = validate(req.body, {
    name: { type: 'string', required: true, min: 2, max: 100, label: 'Name' },
    email: { type: 'string', required: true, max: 254, pattern: EMAIL_RE, label: 'Email' },
    department: { type: 'string', required: true, max: 80, label: 'Department' },
    title: { type: 'string', max: 100 },
    password: { type: 'string', min: 8, max: 200, default: 'Password@123', label: 'Password' },
  });
  if (get('SELECT id FROM users WHERE email=?', email.toLowerCase())) return res.status(409).json({ error: 'Email already exists' });
  const out = run("INSERT INTO users (name,email,password_hash,role,department,title) VALUES (?,?,?, 'employee', ?, ?)",
    name, email.toLowerCase(), bcrypt.hashSync(password, 10), department, title || null);
  assignTraining(Number(out.lastInsertRowid), 'phishing-101', 'New-hire onboarding');
  audit(req.user.id, 'employee.create', { email });
  res.status(201).json({ id: Number(out.lastInsertRowid) });
});

r.post('/training/assign', (req, res) => {
  const { user_ids, slug, reason } = validate(req.body, {
    user_ids: { type: 'array', of: 'int', required: true, max: 1000, label: 'Employees' },
    slug: { type: 'string', required: true, max: 60, pattern: /^[a-z0-9-]+$/, label: 'Module' },
    reason: { type: 'string', max: 200, default: 'Assigned by administrator' },
  });
  if (!get('SELECT 1 FROM modules WHERE slug=?', slug)) return res.status(400).json({ error: 'Unknown module' });
  let n = 0;
  for (const id of user_ids) if (assignTraining(id, slug, reason)) n++;
  audit(req.user.id, 'training.assign', { slug, count: n });
  res.json({ ok: true, assigned: n });
});

r.get('/training', (_req, res) => {
  res.json(all(`SELECT m.id, m.slug, m.title, m.level, m.duration_min, m.icon, m.summary,
                COUNT(p.user_id) assigned, SUM(p.status='completed') completed, ROUND(AVG(CASE WHEN p.status='completed' THEN p.score END)) avg_score
                FROM modules m LEFT JOIN progress p ON p.module_id=m.id GROUP BY m.id ORDER BY m.position, m.id`));
});

// ---------- Adaptive training needs ----------
function trainingNeeds() {
  const users = all("SELECT id, name, department FROM users WHERE role='employee' ORDER BY name");
  const profiles = profilesFor(users.map((u) => u.id));
  const modules = all('SELECT slug, title, level FROM modules ORDER BY position, id');
  const byModule = Object.fromEntries(modules.map((m) => [m.slug, { ...m, employees: [] }]));
  const employees = users.map((u) => {
    const p = profiles.get(u.id);
    for (const r of p.recommendations) byModule[r.slug]?.employees.push({ id: u.id, name: u.name, department: u.department, reason: r.reason, status: r.status });
    return { ...u, weaknesses: p.weaknesses.filter((w) => !w.addressed).map((w) => w.label), strengths: p.strengths.map((x) => x.label),
      recommendations: p.recommendations.map((r) => ({ slug: r.slug, title: r.title, status: r.status })) };
  });
  return { modules: Object.values(byModule).sort((a, b) => b.employees.length - a.employees.length), employees };
}

r.get('/training-needs', (_req, res) => res.json(trainingNeeds()));

r.post('/training/assign-recommended', (req, res) => {
  const { slug } = validate(req.body, { slug: { type: 'string', max: 60, pattern: /^[a-z0-9-]+$/ } });
  const profiles = profilesFor(all("SELECT id FROM users WHERE role='employee'").map((u) => u.id));
  let n = 0;
  for (const [uid, p] of profiles) {
    for (const rec of p.recommendations) {
      if (slug && rec.slug !== slug) continue;
      if (rec.status === 'not_started' || rec.status === 'completed') n += assignTraining(uid, rec.slug, `Recommended: ${rec.reason}`.slice(0, 200)) ? 1 : 0;
    }
  }
  audit(req.user.id, 'training.assign_recommended', { slug: slug || 'all', count: n });
  res.json({ ok: true, assigned: n });
});

r.get('/departments', (_req, res) => res.json(all("SELECT DISTINCT department FROM users WHERE role='employee' ORDER BY department").map((d) => d.department)));

// ---------- Reports ----------
const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  // neutralise spreadsheet formula injection
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

r.get('/reports/employees.csv', async (_req, res) => {
  const scores = new Map((await scoreUsers()).map((s) => [s.id, s]));
  const rows = all("SELECT id, name, email, department, title FROM users WHERE role='employee' ORDER BY name");
  const head = ['Name', 'Email', 'Department', 'Title', 'Risk Score', 'Risk Level', 'Simulations', 'Clicked', 'Submitted', 'Reported', 'Training Completed', 'Training Assigned'];
  const lines = [head.join(',')];
  for (const u of rows) {
    const s = scores.get(u.id);
    lines.push([u.name, u.email, u.department, u.title, s.score, s.level, s.counts.n_phish, s.counts.clicked, s.counts.submitted, s.counts.reported, s.counts.completed, s.counts.assigned].map(csvCell).join(','));
  }
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="phishaware-employee-risk.csv"');
  res.send(lines.join('\n'));
});

r.get('/reports/campaigns.csv', (_req, res) => {
  const rows = all('SELECT c.id, c.name, c.status, c.launched_at, t.name template, t.category FROM campaigns c JOIN templates t ON t.id=c.template_id ORDER BY c.launched_at');
  const lines = ['Campaign,Status,Launched,Template,Category,Sent,Opened %,Clicked %,Submitted %,Reported %,Median minutes to report'];
  for (const c of rows) {
    const s = campaignStats(c.id);
    lines.push([c.name, c.status, c.launched_at, c.template, c.category, s.sent, s.open_rate, s.click_rate, s.submit_rate, s.report_rate, s.median_report_min].map(csvCell).join(','));
  }
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="phishaware-campaigns.csv"');
  res.send(lines.join('\n'));
});

const sendCsv = (res, filename, head, rows) => {
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send([head.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n'));
};

r.get('/reports/departments.csv', async (_req, res) => {
  const scores = new Map((await scoreUsers()).map((x) => [x.id, x]));
  const depts = all("SELECT department, GROUP_CONCAT(id) ids, COUNT(*) n FROM users WHERE role='employee' GROUP BY department ORDER BY department");
  const rows = depts.map((d) => {
    const ids = d.ids.split(',').map(Number);
    const f = funnel(`e.user_id IN (${ids.join(',')})`);
    const t = get(`SELECT COUNT(*) a, SUM(status='completed') c FROM progress WHERE user_id IN (${ids.join(',')})`);
    const assessed = ids.map((i) => scores.get(i)).filter((x) => x.level !== 'Unassessed');
    const avgRisk = assessed.length ? Math.round(assessed.reduce((a, b) => a + b.score, 0) / assessed.length) : '';
    return [d.department, d.n, f.sent, f.click_rate, f.submit_rate, f.report_rate, pct(t.c || 0, t.a), avgRisk, avgRisk === '' ? '' : 100 - avgRisk,
      assessed.filter((x) => x.level === 'High' || x.level === 'Critical').length];
  });
  sendCsv(res, 'phishaware-departments.csv', ['Department', 'Employees', 'Simulations', 'Click rate %', 'Submission rate %', 'Report rate %', 'Training completion %', 'Avg risk score', 'Avg awareness score', 'High/critical employees'], rows);
});

r.get('/reports/training.csv', (_req, res) => {
  const rows = all(`SELECT u.name, u.email, u.department, m.title, p.status, p.score, p.attempts, p.assigned_reason, p.assigned_at, p.completed_at
                    FROM progress p JOIN users u ON u.id=p.user_id JOIN modules m ON m.id=p.module_id WHERE u.role='employee' ORDER BY u.name, m.position`)
    .map((x) => [x.name, x.email, x.department, x.title, x.status, x.score ?? '', x.attempts, x.assigned_reason, x.assigned_at, x.completed_at || '']);
  sendCsv(res, 'phishaware-training.csv', ['Employee', 'Email', 'Department', 'Module', 'Status', 'Best quiz score %', 'Attempts', 'Reason', 'Assigned', 'Completed'], rows);
});

r.get('/audit', (_req, res) => {
  res.json(all('SELECT a.*, u.name actor FROM audit_log a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.id DESC LIMIT 100'));
});

export default r;
