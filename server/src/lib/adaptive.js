// Adaptive simulation: recommends a difficulty level per employee from recent behaviour.
// Beginner     -> simple lures (generic, obvious red flags)
// Intermediate -> fake login pages and suspicious attachments
// Advanced     -> spear-phishing and CEO fraud (personalised, subtle)
import { all } from '../db.js';

export const LEVELS = {
  Beginner: { difficulty: 1, description: 'Simple phishing scenarios with obvious red flags' },
  Intermediate: { difficulty: 2, description: 'Suspicious attachments and fake login requests' },
  Advanced: { difficulty: 3, description: 'Spear-phishing and sophisticated social engineering' },
};

const WINDOW = 4; // most recent simulations considered

export function levelFor(history) {
  const recent = history.slice(0, WINDOW);
  const n = recent.length;
  if (!n) return { level: 'Beginner', reason: 'No simulation history yet. Starting at the beginner level.' };
  const fails = recent.filter((e) => e.clicked_at).length;
  const reports = recent.filter((e) => e.reported_at && !e.clicked_at).length;
  const submitted = recent.some((e) => e.submitted_at);
  const failRate = fails / n;
  const reportRate = reports / n;
  if (failRate >= 0.5 || (submitted && fails >= 1 && recent[0].clicked_at)) {
    return { level: 'Beginner', reason: `Failed ${fails} of the last ${n} simulations${submitted ? ', including entering data' : ''}. Back to basics with extra beginner training.` };
  }
  if (fails === 0 && reportRate >= 0.5 && n >= 2) {
    return { level: 'Advanced', reason: `No clicks and reported ${reports} of the last ${n} simulations. Ready for spear-phishing scenarios.` };
  }
  return { level: 'Intermediate', reason: `Clicked ${fails} and reported ${reports} of the last ${n} simulations. Practising fake logins and attachments.` };
}

// Returns Map<userId, { level, difficulty, reason, recent: {n, fails, reports} }>, using
// only simulations sent before `asOf` (so a launch never uses its own results).
export function recommendLevels(userIds, asOf = new Date().toISOString()) {
  const out = new Map();
  if (!userIds.length) return out;
  const rows = all(
    `SELECT user_id, clicked_at, reported_at, submitted_at FROM emails
     WHERE is_phish = 1 AND sent_at < ? AND user_id IN (${userIds.map(() => '?').join(',')})
     ORDER BY sent_at DESC`, asOf, ...userIds);
  const byUser = new Map(userIds.map((id) => [id, []]));
  for (const r of rows) byUser.get(r.user_id).push(r);
  for (const [id, hist] of byUser) {
    const rec = levelFor(hist);
    const recent = hist.slice(0, WINDOW);
    out.set(id, { ...rec, difficulty: LEVELS[rec.level].difficulty,
      recent: { n: recent.length, fails: recent.filter((e) => e.clicked_at).length, reports: recent.filter((e) => e.reported_at && !e.clicked_at).length } });
  }
  return out;
}
