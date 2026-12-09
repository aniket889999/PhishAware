// Behaviour profile and adaptive training recommendations.
//
// Every phishing template is tagged with the weaknesses it tests (e.g. a fake parcel link tests
// "links" and "urgency"). From an employee's own simulation outcomes we derive, per tag:
//   exposures n, failures f (clicked), the most recent failure.
// A tag becomes a weakness when f ≥ 1 and (f / n ≥ 0.5 or one of the employee's two most recent
// resolved simulations was a failure on that tag). A tag becomes a strength when n ≥ 2 and f = 0.
// Each weakness maps to one training module. A weakness is "addressed" once that module has been
// completed after the latest failure; addressed weaknesses are no longer recommended.
// Everything here is deterministic and explainable: no randomness, no model.
import { all, parseJson } from '../db.js';

export const WEAKNESSES = {
  links: { label: 'Suspicious links', module: 'url-forensics',
    weakness: 'Clicks links without checking where they really go', strength: 'Checks link destinations before clicking' },
  sender: { label: 'Fake senders', module: 'suspicious-emails',
    weakness: 'Trusts emails from look-alike or unknown sender addresses', strength: 'Spots fake and look-alike sender addresses' },
  urgency: { label: 'Urgent or threatening messages', module: 'social-engineering',
    weakness: 'Acts on pressure: deadlines, threats or rewards', strength: 'Stays calm under urgent or threatening messages' },
  authority: { label: 'Impersonated executives', module: 'bec-ceo-fraud',
    weakness: 'Follows requests that appear to come from executives', strength: 'Verifies unusual requests from executives' },
  attachments: { label: 'Suspicious attachments', module: 'attachments-malware',
    weakness: 'Opens unexpected attachments', strength: 'Avoids unexpected attachments' },
  credentials: { label: 'Credential requests', module: 'credential-safety',
    weakness: 'Enters passwords on pages reached from email links', strength: 'Never enters credentials on simulated pages' },
  reporting: { label: 'Reporting', module: 'reporting-response',
    weakness: 'Rarely reports suspicious emails', strength: 'Reports phishing consistently' },
};

const fmt = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// Simulations whose outcome is known: the employee acted, or the campaign has closed.
const RESOLVED = `(e.clicked_at IS NOT NULL OR e.reported_at IS NOT NULL OR e.campaign_id IS NULL OR c.status = 'completed')`;

export function profilesFor(userIds) {
  if (!userIds.length) return new Map();
  const ph = userIds.map(() => '?').join(',');
  const emails = all(
    `SELECT e.user_id, e.sent_at, e.opened_at, e.clicked_at, e.submitted_at, e.reported_at, e.is_phish, ${RESOLVED} AS resolved,
            t.name template, t.tags
     FROM emails e JOIN templates t ON t.id = e.template_id LEFT JOIN campaigns c ON c.id = e.campaign_id
     WHERE e.user_id IN (${ph}) ORDER BY e.sent_at DESC`, ...userIds);
  const progress = all(
    `SELECT p.user_id, m.slug, m.title, p.status, p.score, p.completed_at, p.attempts FROM progress p JOIN modules m ON m.id = p.module_id
     WHERE p.user_id IN (${ph})`, ...userIds);
  const modules = new Map(all('SELECT slug, title, duration_min, level FROM modules').map((m) => [m.slug, m]));

  const out = new Map();
  for (const id of userIds) {
    const mine = emails.filter((e) => e.user_id === id);
    const phish = mine.filter((e) => e.is_phish && e.resolved);
    const legit = mine.filter((e) => !e.is_phish);
    const prog = new Map(progress.filter((p) => p.user_id === id).map((p) => [p.slug, p]));
    const done = (slug, after) => {
      const p = prog.get(slug);
      return p?.status === 'completed' && (!after || (p.completed_at && p.completed_at > after));
    };
    const recent2 = new Set(phish.slice(0, 2));

    // ---- per-tag exposure / failure counts
    const stats = {};
    for (const e of phish) {
      for (const tag of parseJson(e.tags, [])) {
        const s = (stats[tag] ||= { n: 0, fails: 0, last: null, recentFail: false });
        s.n++;
        if (e.clicked_at) {
          s.fails++;
          if (!s.last) s.last = e; // emails are newest-first
          if (recent2.has(e)) s.recentFail = true;
        }
      }
    }
    // Credential submissions and reporting are measured directly rather than via tags.
    const submits = phish.filter((e) => e.submitted_at);
    stats.credentials = { ...(stats.credentials || { n: 0 }), fails: submits.length, last: submits[0] || null,
      recentFail: submits.some((e) => recent2.has(e)) };
    const notClicked = phish.filter((e) => !e.clicked_at);
    const reported = notClicked.filter((e) => e.reported_at).length;

    const weaknesses = [];
    const strengths = [];
    for (const [key, s] of Object.entries(stats)) {
      const w = WEAKNESSES[key];
      if (!w || key === 'reporting') continue;
      const rate = s.n ? s.fails / s.n : 0;
      if (s.fails >= 1 && (rate >= 0.5 || s.recentFail)) {
        const addressed = done(w.module, s.last?.clicked_at);
        const detail = key === 'credentials'
          ? `Entered data on a simulated sign-in page ${s.fails} time${s.fails > 1 ? 's' : ''}`
          : `Clicked ${s.fails} of ${s.n} simulation${s.n > 1 ? 's' : ''} that tested this`;
        weaknesses.push({ key, label: w.label, description: w.weakness, exposures: s.n, failures: s.fails, rate: Math.round(rate * 100),
          detail, last: s.last && { template: s.last.template, date: s.last.clicked_at || s.last.sent_at }, module: w.module, addressed });
      } else if (s.n >= 2 && s.fails === 0) {
        strengths.push({ key, label: w.label, description: w.strength, detail: `0 clicks across ${s.n} simulations that tested this` });
      }
    }
    if (notClicked.length >= 2) {
      const rr = reported / notClicked.length;
      if (rr < 0.34) {
        weaknesses.push({ key: 'reporting', label: WEAKNESSES.reporting.label, description: WEAKNESSES.reporting.weakness,
          exposures: notClicked.length, failures: notClicked.length - reported, rate: Math.round((1 - rr) * 100),
          detail: `Reported ${reported} of the ${notClicked.length} phishing emails that were not clicked`, last: null,
          module: 'reporting-response', addressed: done('reporting-response', phish[0]?.sent_at) });
      } else if (rr >= 0.5) {
        strengths.push({ key: 'reporting', label: WEAKNESSES.reporting.label, description: WEAKNESSES.reporting.strength,
          detail: `Reported ${reported} of the ${notClicked.length} phishing emails that were not clicked` });
      }
    }
    weaknesses.sort((a, b) => Number(a.addressed) - Number(b.addressed) || b.failures - a.failures || b.rate - a.rate);

    // ---- recommendations: one per unaddressed weakness, plus the basics when needed
    const recs = [];
    const push = (slug, reason, priority) => {
      if (recs.some((r) => r.slug === slug) || done(slug) && !weaknesses.some((w) => w.module === slug && !w.addressed)) return;
      const m = modules.get(slug);
      if (!m) return;
      const p = prog.get(slug);
      recs.push({ slug, title: m.title, level: m.level, duration_min: m.duration_min, reason, priority,
        status: p?.status || 'not_started', score: p?.score ?? null });
    };
    for (const w of weaknesses.filter((x) => !x.addressed)) {
      const when = w.last ? ` (most recent: "${w.last.template}", ${fmt(w.last.date)})` : '';
      push(w.module, `${w.detail}${when}.`, w.failures * 2 + (w.rate >= 50 ? 2 : 0) + (stats[w.key]?.recentFail ? 3 : 0));
    }
    const totalFails = phish.filter((e) => e.clicked_at).length;
    if (!phish.length) push('phishing-101', 'No simulation history yet. Start with the basics.', 1);
    else if (totalFails >= 2 && !done('phishing-101')) push('phishing-101', `Clicked ${totalFails} simulations in total. Refresh the fundamentals.`, totalFails);
    recs.sort((a, b) => b.priority - a.priority);

    const falseReports = legit.filter((e) => e.reported_at).length;
    out.set(id, {
      observed: {
        simulations: mine.filter((e) => e.is_phish).length, resolved: phish.length,
        opened: phish.filter((e) => e.opened_at).length, clicked: totalFails, submitted: submits.length,
        reported: phish.filter((e) => e.reported_at).length, legitimate: legit.length, false_reports: falseReports,
      },
      weaknesses, strengths, recommendations: recs,
      notes: falseReports >= 2 ? [`Reported ${falseReports} legitimate emails as phishing. Caution is good; checking the sender domain avoids false alarms.`] : [],
      completed: [...prog.values()].filter((p) => p.status === 'completed')
        .map((p) => ({ slug: p.slug, title: p.title, score: p.score, attempts: p.attempts, completed_at: p.completed_at }))
        .sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || '')),
    });
  }
  return out;
}

export const profileFor = (userId) => profilesFor([userId]).get(userId);
