// Behavioural risk scoring. Primary scorer is the Python ML service (logistic regression
// trained on behavioural features). If it is unreachable, an equivalent, documented
// rule-based model is used so the platform keeps working.
import { all } from '../db.js';

const ML_URL = process.env.ML_URL || 'http://127.0.0.1:5001';
let mlOnline = null;

export const getMlStatus = () => mlOnline;

async function callMl(path, body) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1500);
    const r = await fetch(ML_URL + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (!r.ok) throw new Error('ml ' + r.status);
    mlOnline = true;
    return await r.json();
  } catch {
    mlOnline = false;
    return null;
  }
}

// asOf (ISO string) restricts to simulations sent and training completed by that moment,
// which lets the platform reconstruct each employee's risk at any past point in time.
export function behaviourFeatures(userIds = null, asOf = null) {
  const where = userIds ? `WHERE u.id IN (${userIds.map(() => '?').join(',')})` : "WHERE u.role = 'employee'";
  const cut = asOf || '9999';
  const rows = all(
    `SELECT u.id,
      SUM(CASE WHEN e.is_phish = 1 THEN 1 ELSE 0 END) AS n_phish,
      SUM(CASE WHEN e.is_phish = 1 AND e.opened_at IS NOT NULL THEN 1 ELSE 0 END) AS opened,
      SUM(CASE WHEN e.is_phish = 1 AND e.clicked_at IS NOT NULL THEN 1 ELSE 0 END) AS clicked,
      SUM(CASE WHEN e.is_phish = 1 AND e.submitted_at IS NOT NULL THEN 1 ELSE 0 END) AS submitted,
      SUM(CASE WHEN e.is_phish = 1 AND e.reported_at IS NOT NULL THEN 1 ELSE 0 END) AS reported,
      SUM(CASE WHEN e.is_phish = 0 THEN 1 ELSE 0 END) AS n_legit,
      SUM(CASE WHEN e.is_phish = 0 AND e.reported_at IS NOT NULL THEN 1 ELSE 0 END) AS false_reports
     FROM users u LEFT JOIN emails e ON e.user_id = u.id AND e.sent_at <= ? ${where} GROUP BY u.id`,
    cut, ...(userIds || [])
  );
  const prog = all(
    `SELECT user_id, COUNT(*) AS assigned,
       SUM(CASE WHEN status='completed' AND completed_at <= ? THEN 1 ELSE 0 END) AS completed,
       AVG(CASE WHEN status='completed' AND completed_at <= ? THEN score END) AS quiz_avg
     FROM progress WHERE assigned_at <= ? GROUP BY user_id`, cut, cut, cut
  );
  const pm = new Map(prog.map((p) => [p.user_id, p]));
  // Recent behaviour: click rate over each employee's last (up to) 3 phishing simulations before the cut-off.
  const recent = new Map();
  for (const e of all(`SELECT user_id, clicked_at FROM emails WHERE is_phish = 1 AND sent_at <= ? ORDER BY sent_at DESC`, cut)) {
    const list = recent.get(e.user_id) || [];
    if (list.length < 3) { list.push(e.clicked_at ? 1 : 0); recent.set(e.user_id, list); }
  }
  return rows.map((r) => {
    const n = r.n_phish || 0;
    const p = pm.get(r.id) || { assigned: 0, completed: 0, quiz_avg: null };
    return {
      id: r.id,
      counts: { ...r, assigned: p.assigned, completed: p.completed },
      features: {
        n_phish: n,
        open_rate: n ? r.opened / n : 0,
        click_rate: n ? r.clicked / n : 0,
        submit_rate: n ? r.submitted / n : 0,
        report_rate: n ? r.reported / n : 0,
        false_report_rate: r.n_legit ? r.false_reports / r.n_legit : 0,
        training_completion: p.assigned ? p.completed / p.assigned : 0,
        quiz_avg: p.quiz_avg != null ? p.quiz_avg / 100 : 0,
        recent_click_rate: recent.get(r.id)?.length ? recent.get(r.id).reduce((a, b) => a + b, 0) / recent.get(r.id).length : 0,
      },
    };
  });
}

// Rule-based fallback, used only when the ML service is unreachable. These are hand-set,
// documented weights (not learned): a logistic function over the same 8 features as the ML model,
// with the same sign for every feature as the trained model.
//   risk = round(100 × 1 / (1 + e^-(−0.6 + Σ weight_k × feature_k)))
export const COEF = {
  intercept: -0.6,
  click_rate: 3.2, submit_rate: 3.6, open_rate: 0.4, report_rate: -2.8,
  training_completion: -1.3, quiz_avg: -0.9, false_report_rate: -0.2, recent_click_rate: 1.5,
};
// With fewer than MIN_HISTORY resolved simulations a score is shown as provisional.
export const MIN_HISTORY = 3;
const LABELS = {
  click_rate: 'Clicks simulated phishing links',
  submit_rate: 'Submits credentials on fake pages',
  open_rate: 'Opens suspicious emails',
  report_rate: 'Reports phishing emails',
  training_completion: 'Training completion',
  quiz_avg: 'Quiz performance',
  false_report_rate: 'Cautious reporting of safe emails',
  recent_click_rate: 'Clicks in the last 3 simulations',
};

function fallbackScore(f) {
  let z = COEF.intercept;
  const factors = [];
  for (const k of Object.keys(LABELS)) {
    const c = COEF[k] * (f[k] || 0);
    z += c;
    factors.push({ key: k, label: LABELS[k], impact: +c.toFixed(3) });
  }
  const score = Math.round((1 / (1 + Math.exp(-z))) * 100);
  return { score, factors: factors.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact)) };
}

export const riskLevel = (s) => (s >= 72 ? 'Critical' : s >= 55 ? 'High' : s >= 35 ? 'Medium' : 'Low');

export async function scoreUsers(userIds = null, asOf = null) {
  const feats = behaviourFeatures(userIds, asOf);
  const ml = await callMl('/risk', { users: feats.map((x) => ({ id: x.id, features: x.features })) });
  const mlMap = new Map((ml?.results || []).map((r) => [r.id, r]));
  return feats.map((x) => {
    const r = mlMap.get(x.id) || fallbackScore(x.features);
    const score = x.features.n_phish === 0 ? 50 : r.score;
    return {
      ...x,
      score,
      level: x.features.n_phish === 0 ? 'Unassessed' : riskLevel(score),
      factors: r.factors,
      engine: mlMap.has(x.id) ? 'ml' : 'rules',
      confidence: x.features.n_phish === 0 ? 'none' : x.features.n_phish < MIN_HISTORY ? 'provisional' : 'established',
    };
  });
}

// ---------------- Email analyzer ----------------
const URGENT = /\b(urgent|immediately|asap|expire[sd]?|within \d+ (hours?|minutes?)|suspend(ed)?|locked|final notice|action required|verify now)\b/i;
const CRED = /\b(password|verify your account|sign in|log ?in|credentials|ssn|bank details|direct.deposit|confirm your (account|identity))\b/i;
const MONEY = /\b(gift ?cards?|wire transfer|bitcoin|crypto|invoice|payment|refund|\$\d+)\b/i;
const SECRECY = /\b(keep this between us|confidential|don'?t tell|discreet(ly)?)\b/i;
const GENERIC = /\b(dear (user|customer|employee|sir|madam|valued))\b/i;

// Explainable indicators, grouped into four categories shown in the UI.
export const INDICATOR_GROUPS = {
  sender: 'Suspicious sender domain',
  urgency: 'Urgent or threatening language',
  links: 'Suspicious links or attachments',
  sensitive: 'Requests for sensitive information or money',
};

export function heuristicAnalyze({ sender = '', subject = '', body = '', url = '' }, orgDomain = 'acme-corp.com') {
  const text = `${subject}\n${body}`;
  const flags = [];
  const add = (group, label, detail, weight) => flags.push({ group, group_label: INDICATOR_GROUPS[group], label, detail, weight });
  const senderDomain = (sender.split('@')[1] || '').toLowerCase().trim();
  if (senderDomain && senderDomain !== orgDomain && senderDomain.includes(orgDomain.split('.')[0]))
    add('sender', 'Look-alike sender domain', `"${senderDomain}" imitates ${orgDomain}`, 0.3);
  if (/(gmail|yahoo|outlook|hotmail)\.com$/.test(senderDomain) && /(ceo|director|manager|hr|payroll|it)/i.test(sender + text))
    add('sender', 'Authority from a free email account', 'An executive or department request sent from a personal mailbox', 0.25);
  if (URGENT.test(text)) add('urgency', 'Urgency or pressure', 'Deadlines, threats of suspension or lockout', 0.2);
  if (SECRECY.test(text)) add('urgency', 'Secrecy', 'Asks you to keep the request quiet', 0.2);
  if (GENERIC.test(text)) add('urgency', 'Generic greeting', 'Not addressed to you by name', 0.1);
  if (CRED.test(text)) add('sensitive', 'Asks for credentials or account details', 'Sign-in, password or bank-detail request', 0.2);
  if (MONEY.test(text)) add('sensitive', 'Money or payment request', 'Payments, gift cards or transfers', 0.15);
  const u = url || (text.match(/https?:\/\/\S+/) || [''])[0];
  if (u) {
    if (/https?:\/\/\d+\.\d+\.\d+\.\d+/.test(u)) add('links', 'Link to a raw IP address', u, 0.3);
    if (/^http:\/\//.test(u)) add('links', 'Unencrypted link', 'Uses http:// instead of https://', 0.1);
    if (/\.(info|xyz|top|click|zip|co)(\/|$)/.test(u)) add('links', 'Risky top-level domain', u, 0.15);
    try {
      const host = new URL(u).hostname;
      if (host.includes(orgDomain) && !host.endsWith(orgDomain)) add('links', 'Subdomain trick', `${host} is not owned by ${orgDomain}`, 0.35);
      else if (!host.endsWith(orgDomain)) add('links', 'External link', `Points outside the organisation: ${host}`, 0.05);
    } catch { /* ignore */ }
  }
  if (/\.(docm|xlsm|zip|exe|js|iso|html?)\b/i.test(text + u)) add('links', 'Risky attachment type', 'Macro, executable, archive or HTML file', 0.25);
  const p = Math.min(0.98, 0.05 + flags.reduce((s, f) => s + f.weight, 0));
  return { probability: +p.toFixed(3), flags };
}

export async function getMlMetrics() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1500);
    const r = await fetch(ML_URL + '/metrics', { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error('ml ' + r.status);
    mlOnline = true;
    return await r.json();
  } catch {
    mlOnline = false;
    return null;
  }
}

export async function analyzeEmail(input) {
  const ml = await callMl('/analyze', input);
  const h = heuristicAnalyze(input);
  if (ml) {
    // Blend text model with explainable rule signals.
    const prob = +(0.6 * ml.probability + 0.4 * h.probability).toFixed(3);
    return { probability: prob, model_probability: ml.probability, rule_probability: h.probability, top_terms: ml.top_terms || [], flags: h.flags, engine: 'ml+rules', status: 'prediction' };
  }
  return { ...h, rule_probability: h.probability, top_terms: [], engine: 'rules', status: 'prediction' };
}

// Risk and awareness over time for one employee: a point-in-time snapshot one week after
// each simulation they received (or now, if that week has not ended).
export async function riskHistory(userId) {
  const sims = all(`SELECT e.sent_at, c.name campaign FROM emails e LEFT JOIN campaigns c ON c.id=e.campaign_id
                    WHERE e.user_id=? AND e.is_phish=1 ORDER BY e.sent_at`, userId);
  const now = new Date().toISOString();
  const points = [];
  for (const s of sims) {
    const week = new Date(new Date(s.sent_at).getTime() + 7 * 86400000).toISOString();
    const asOf = week < now ? week : now;
    const [r] = await scoreUsers([userId], asOf);
    points.push({ date: s.sent_at.slice(0, 10), campaign: s.campaign, risk: r.score, awareness: 100 - r.score });
  }
  return points;
}
