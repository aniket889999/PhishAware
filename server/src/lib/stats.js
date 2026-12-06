import { get, all } from '../db.js';

const pct = (a, b) => (b ? +((a / b) * 100).toFixed(1) : 0);

// Aggregate funnel for any filter over phishing emails.
export function funnel(where = '1=1', ...params) {
  const r = get(
    `SELECT COUNT(*) sent,
       SUM(opened_at IS NOT NULL) opened,
       SUM(clicked_at IS NOT NULL) clicked,
       SUM(submitted_at IS NOT NULL) submitted,
       SUM(reported_at IS NOT NULL) reported
     FROM emails e WHERE e.is_phish = 1 AND ${where}`, ...params);
  const sent = r.sent || 0;
  const clicked = r.clicked || 0;
  return {
    sent, opened: r.opened || 0, clicked, submitted: r.submitted || 0, reported: r.reported || 0,
    open_rate: pct(r.opened, sent), click_rate: pct(clicked, sent),
    submit_rate: pct(r.submitted, sent), report_rate: pct(r.reported, sent),
    phish_prone: pct(clicked, sent),
  };
}

export function medianMinutes(where = '1=1', col = 'reported_at', ...params) {
  const rows = all(
    `SELECT (julianday(${col}) - julianday(sent_at)) * 1440 AS m FROM emails e
     WHERE e.is_phish=1 AND ${col} IS NOT NULL AND ${where} ORDER BY m`, ...params);
  if (!rows.length) return null;
  return Math.round(rows[Math.floor(rows.length / 2)].m);
}

export function campaignStats(id) {
  return { ...funnel('e.campaign_id = ?', id), median_report_min: medianMinutes('e.campaign_id = ?', 'reported_at', id) };
}

export function trend() {
  return all(`SELECT c.id, c.name, c.launched_at, t.difficulty FROM campaigns c JOIN templates t ON t.id=c.template_id
              WHERE c.launched_at IS NOT NULL AND t.is_phish=1 ORDER BY c.launched_at`).map((c) => {
    const f = funnel('e.campaign_id = ?', c.id);
    return { id: c.id, name: c.name, date: c.launched_at.slice(0, 10), click_rate: f.click_rate, report_rate: f.report_rate, submit_rate: f.submit_rate };
  });
}

export function trainingSummary(userId = null) {
  const r = get(`SELECT COUNT(*) assigned, SUM(status='completed') completed, SUM(status='in_progress') in_progress,
                 AVG(CASE WHEN status='completed' THEN score END) avg_score FROM progress ${userId ? 'WHERE user_id = ?' : ''}`,
    ...(userId ? [userId] : []));
  return { assigned: r.assigned || 0, completed: r.completed || 0, in_progress: r.in_progress || 0,
    completion_rate: pct(r.completed, r.assigned), avg_score: r.avg_score ? Math.round(r.avg_score) : null };
}

export { pct };
