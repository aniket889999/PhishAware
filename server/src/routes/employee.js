import { Router } from 'express';
import { all, get, run, parseJson } from '../db.js';
import { requireAuth } from '../lib/auth.js';
import { scoreUsers, riskHistory } from '../lib/risk.js';
import { funnel, trainingSummary } from '../lib/stats.js';
import { recordAction, personalize } from '../lib/sim.js';
import { recommendLevels, LEVELS } from '../lib/adaptive.js';
import { profileFor } from '../lib/profile.js';

const r = Router();
r.use(requireAuth);

function points(userId) {
  const f = get(`SELECT SUM(is_phish=1 AND reported_at IS NOT NULL) rep, SUM(is_phish=1 AND clicked_at IS NOT NULL) clk,
                 SUM(is_phish=1 AND submitted_at IS NOT NULL) sub FROM emails WHERE user_id=?`, userId);
  const t = get("SELECT COUNT(*) n, COALESCE(SUM(score),0) s FROM progress WHERE user_id=? AND status='completed'", userId);
  return Math.max(0, (f.rep || 0) * 50 + t.n * 30 + Math.round(t.s / 10) - (f.clk || 0) * 15 - (f.sub || 0) * 15);
}

function badges(userId) {
  const f = get(`SELECT SUM(is_phish=1 AND reported_at IS NOT NULL) rep FROM emails WHERE user_id=?`, userId);
  const last3 = all('SELECT clicked_at FROM emails WHERE user_id=? AND is_phish=1 ORDER BY sent_at DESC LIMIT 3', userId);
  const tr = trainingSummary(userId);
  const ace = get("SELECT COUNT(*) n FROM progress WHERE user_id=? AND score=100", userId).n;
  return [
    { id: 'first-catch', name: 'First Catch', desc: 'Reported your first phish', icon: 'Fish', earned: f.rep >= 1 },
    { id: 'hunter', name: 'Phish Hunter', desc: 'Reported 3 phishing emails', icon: 'Crosshair', earned: f.rep >= 3 },
    { id: 'sharp-eye', name: 'Sharp Eye', desc: 'No clicks in your last 3 simulations', icon: 'Eye', earned: last3.length === 3 && last3.every((x) => !x.clicked_at) },
    { id: 'scholar', name: 'Scholar', desc: 'Completed all assigned training', icon: 'GraduationCap', earned: tr.assigned > 0 && tr.completed === tr.assigned },
    { id: 'ace', name: 'Quiz Ace', desc: 'Scored 100% on a quiz', icon: 'Trophy', earned: ace > 0 },
  ];
}

r.get('/dashboard', async (req, res) => {
  const [risk] = await scoreUsers([req.user.id]);
  const orgFunnel = funnel();
  const mine = funnel('e.user_id = ?', req.user.id);
  res.json({
    user: req.user,
    risk,
    awareness: risk.level === 'Unassessed' ? null : 100 - risk.score,
    awareness_history: await riskHistory(req.user.id),
    profile: profileFor(req.user.id),
    simulation: (({ level, reason }) => ({ level, reason, description: LEVELS[level].description }))(recommendLevels([req.user.id]).get(req.user.id)),
    stats: mine,
    org: { click_rate: orgFunnel.click_rate, report_rate: orgFunnel.report_rate },
    points: points(req.user.id),
    badges: badges(req.user.id),
    training: trainingSummary(req.user.id),
    assigned: all(`SELECT m.slug, m.title, m.duration_min, m.icon, p.status, p.assigned_reason FROM progress p JOIN modules m ON m.id=p.module_id
                   WHERE p.user_id=? AND p.status != 'completed' ORDER BY p.assigned_at DESC`, req.user.id),
    unread: get('SELECT COUNT(*) n FROM emails WHERE user_id=? AND opened_at IS NULL AND deleted_at IS NULL AND reported_at IS NULL', req.user.id).n,
    // Only the employee's own results. A clicked simulation links to its lesson (red flags + why it was risky).
    history: all(`SELECT e.sent_at, e.clicked_at, e.submitted_at, e.reported_at, t.name, t.category, t.red_flags FROM emails e JOIN templates t ON t.id=e.template_id
                  JOIN campaigns c ON c.id=e.campaign_id WHERE e.user_id=? AND e.is_phish=1 AND (c.status='completed' OR e.clicked_at IS NOT NULL OR e.reported_at IS NOT NULL)
                  ORDER BY e.sent_at DESC LIMIT 8`, req.user.id).map(({ red_flags, ...h }) => ({
      ...h, red_flags: h.clicked_at ? parseJson(red_flags, []) : [] })),
  });
});

// ---------- Simulated inbox ----------
// Never expose is_phish / red flags for an email until the user has acted on it.
function inboxItem(e, full = false) {
  const resolved = !!(e.reported_at || e.clicked_at);
  const who = { name: e.user_name, department: e.user_department };
  const body = personalize(e.body, who);
  const out = {
    id: e.id, sender_name: e.sender_name, sender_email: e.sender_email, subject: personalize(e.subject, who),
    preview: body.replace(/\s+/g, ' ').slice(0, 110), sent_at: e.sent_at,
    read: !!e.opened_at, reported: !!e.reported_at, has_link: !!e.link_text,
    attachment: e.landing_type === 'attachment',
  };
  if (full) {
    Object.assign(out, { body, link_text: e.link_text, display_url: e.display_url, token: e.token });
    if (resolved) Object.assign(out, { verdict: e.is_phish ? 'phish' : 'safe', red_flags: parseJson(e.red_flags, []), category: e.category });
  }
  return out;
}

const INBOX_SQL = `SELECT e.*, t.sender_name, t.sender_email, t.subject, t.body, t.link_text, t.display_url, t.landing_type, t.red_flags, t.category,
                   u.name user_name, u.department user_department
                   FROM emails e JOIN templates t ON t.id=e.template_id JOIN users u ON u.id=e.user_id`;

r.get('/inbox', (req, res) => {
  const folder = req.query.folder === 'reported' ? 'e.reported_at IS NOT NULL' : 'e.reported_at IS NULL AND e.deleted_at IS NULL';
  res.json(all(`${INBOX_SQL} WHERE e.user_id=? AND ${folder} ORDER BY e.sent_at DESC`, req.user.id).map((e) => inboxItem(e)));
});

r.get('/inbox/:id', (req, res) => {
  let e = get(`${INBOX_SQL} WHERE e.id=? AND e.user_id=?`, req.params.id, req.user.id);
  if (!e) return res.status(404).json({ error: 'Not found' });
  if (!e.opened_at) {
    recordAction(e, 'opened');
    e = get(`${INBOX_SQL} WHERE e.id=?`, e.id);
  }
  res.json(inboxItem(e, true));
});

r.post('/inbox/:id/report', (req, res) => {
  const e = get(`${INBOX_SQL} WHERE e.id=? AND e.user_id=?`, req.params.id, req.user.id);
  if (!e) return res.status(404).json({ error: 'Not found' });
  const already = !!e.reported_at;
  recordAction(e, 'reported', undefined, { reason: typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 120) : null });
  const updated = get(`${INBOX_SQL} WHERE e.id=?`, e.id);
  res.json({
    ok: true, already, verdict: e.is_phish ? 'phish' : 'safe',
    message: e.is_phish
      ? (e.clicked_at ? 'Good call reporting it — even after clicking, fast reporting limits damage.' : 'Great catch! This was a simulated phishing email. +50 points')
      : 'Thanks for staying alert! This one was actually legitimate — but reporting when unsure is always the right call.',
    email: inboxItem(updated, true),
  });
});

r.post('/inbox/:id/delete', (req, res) => {
  const e = get('SELECT * FROM emails WHERE id=? AND user_id=?', req.params.id, req.user.id);
  if (!e) return res.status(404).json({ error: 'Not found' });
  recordAction(e, 'deleted');
  res.json({ ok: true });
});

// ---------- Training ----------
r.get('/training', (req, res) => {
  res.json(all(`SELECT m.slug, m.title, m.summary, m.level, m.duration_min, m.icon, p.status, p.score, p.assigned_reason, p.completed_at
                FROM modules m LEFT JOIN progress p ON p.module_id=m.id AND p.user_id=? ORDER BY m.position, m.id`, req.user.id));
});

r.get('/training/:slug', (req, res) => {
  const m = get('SELECT * FROM modules WHERE slug=?', req.params.slug);
  if (!m) return res.status(404).json({ error: 'Not found' });
  const p = get('SELECT * FROM progress WHERE user_id=? AND module_id=?', req.user.id, m.id);
  if (!p) run("INSERT INTO progress (user_id, module_id, status, assigned_reason) VALUES (?,?, 'in_progress', 'Self-enrolled')", req.user.id, m.id);
  else if (p.status === 'assigned') run("UPDATE progress SET status='in_progress' WHERE user_id=? AND module_id=?", req.user.id, m.id);
  const quiz = parseJson(m.quiz, []).map(({ q, options }) => ({ q, options }));
  res.json({ ...m, sections: parseJson(m.sections, []), objectives: parseJson(m.objectives, []), warning_signs: parseJson(m.warning_signs, []), quiz, progress: get('SELECT * FROM progress WHERE user_id=? AND module_id=?', req.user.id, m.id) });
});

r.post('/training/:slug/quiz', (req, res) => {
  const m = get('SELECT * FROM modules WHERE slug=?', req.params.slug);
  if (!m) return res.status(404).json({ error: 'Not found' });
  const quiz = parseJson(m.quiz, []);
  const answers = Array.isArray(req.body?.answers) ? req.body.answers.slice(0, quiz.length).map((a) => (Number.isInteger(a) ? a : -1)) : [];
  const results = quiz.map((q, i) => ({ correct: answers[i] === q.answer, answer: q.answer, explain: q.explain }));
  const score = Math.round((results.filter((x) => x.correct).length / quiz.length) * 100);
  const passed = score >= 70;
  run(`INSERT INTO progress (user_id, module_id, status, score, attempts, assigned_reason, completed_at) VALUES (?,?,?,?,1,'Self-enrolled',?)
       ON CONFLICT(user_id, module_id) DO UPDATE SET attempts=attempts+1,
         score=MAX(COALESCE(score,0), excluded.score),
         status=CASE WHEN excluded.status='completed' OR status='completed' THEN 'completed' ELSE 'in_progress' END,
         completed_at=COALESCE(completed_at, excluded.completed_at)`,
    req.user.id, m.id, passed ? 'completed' : 'in_progress', score, passed ? new Date().toISOString() : null);
  res.json({ score, passed, results });
});

// ---------- Leaderboard ----------
r.get('/leaderboard', (req, res) => {
  const users = all("SELECT id, name, department FROM users WHERE role='employee'");
  const ranked = users.map((u) => ({ ...u, points: points(u.id) })).sort((a, b) => b.points - a.points);
  const depts = {};
  ranked.forEach((u) => { (depts[u.department] ||= { department: u.department, points: 0, n: 0 }); depts[u.department].points += u.points; depts[u.department].n++; });
  res.json({
    individuals: ranked.slice(0, 10).map((u, i) => ({ rank: i + 1, name: u.name, department: u.department, points: u.points, me: u.id === req.user.id })),
    me: { rank: ranked.findIndex((u) => u.id === req.user.id) + 1, points: points(req.user.id), total: ranked.length },
    departments: Object.values(depts).map((d) => ({ department: d.department, avg_points: Math.round(d.points / d.n) })).sort((a, b) => b.avg_points - a.avg_points),
  });
});

export default r;
