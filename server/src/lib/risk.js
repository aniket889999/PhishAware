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

export function behaviourFeatures(userIds = null) {
  const where = userIds ? `WHERE u.id IN (${userIds.map(() => '?').join(',')})` : "WHERE u.role = 'employee'";
  const rows = all(
    `SELECT u.id,
      SUM(CASE WHEN e.is_phish = 1 THEN 1 ELSE 0 END) AS n_phish,
      SUM(CASE WHEN e.is_phish = 1 AND e.opened_at IS NOT NULL THEN 1 ELSE 0 END) AS opened,
      SUM(CASE WHEN e.is_phish = 1 AND e.clicked_at IS NOT NULL THEN 1 ELSE 0 END) AS clicked,
      SUM(CASE WHEN e.is_phish = 1 AND e.submitted_at IS NOT NULL THEN 1 ELSE 0 END) AS submitted,
      SUM(CASE WHEN e.is_phish = 1 AND e.reported_at IS NOT NULL THEN 1 ELSE 0 END) AS reported,
      SUM(CASE WHEN e.is_phish = 0 THEN 1 ELSE 0 END) AS n_legit,
      SUM(CASE WHEN e.is_phish = 0 AND e.reported_at IS NOT NULL THEN 1 ELSE 0 END) AS false_reports
     FROM users u LEFT JOIN emails e ON e.user_id = u.id ${where} GROUP BY u.id`,
    ...(userIds || [])
  );
  const prog = all(
    `SELECT user_id, COUNT(*) AS assigned,
       SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
       AVG(CASE WHEN status='completed' THEN score END) AS quiz_avg
     FROM progress GROUP BY user_id`
  );
  const pm = new Map(prog.map((p) => [p.user_id, p]));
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
      },
    };
  });
}

// Fallback model — coefficients mirror ml/model defaults.
const COEF = {
  intercept: -0.6,
  click_rate: 3.2, submit_rate: 3.6, open_rate: 0.4, report_rate: -2.8,
  training_completion: -1.3, quiz_avg: -0.9, false_report_rate: -0.2,
};
const LABELS = {
  click_rate: 'Clicks simulated phishing links',
  submit_rate: 'Submits credentials on fake pages',
  open_rate: 'Opens suspicious emails',
  report_rate: 'Reports phishing emails',
  training_completion: 'Training completion',
  quiz_avg: 'Quiz performance',
  false_report_rate: 'Cautious reporting of safe emails',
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

export async function scoreUsers(userIds = null) {
  const feats = behaviourFeatures(userIds);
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
    };
  });
}

// ---------------- Email analyzer ----------------
const URGENT = /\b(urgent|immediately|asap|expire[sd]?|within \d+ (hours?|minutes?)|suspend(ed)?|locked|final notice|action required|verify now)\b/i;
const CRED = /\b(password|verify your account|sign in|log ?in|credentials|ssn|bank details|direct.deposit|confirm your (account|identity))\b/i;
const MONEY = /\b(gift ?cards?|wire transfer|bitcoin|crypto|invoice|payment|refund|\$\d+)\b/i;
const SECRECY = /\b(keep this between us|confidential|don'?t tell|discreet(ly)?)\b/i;
const GENERIC = /\b(dear (user|customer|employee|sir|madam|valued))\b/i;

export function heuristicAnalyze({ sender = '', subject = '', body = '', url = '' }, orgDomain = 'acme-corp.com') {
  const text = `${subject}\n${body}`;
  const flags = [];
  const senderDomain = (sender.split('@')[1] || '').toLowerCase().trim();
  if (senderDomain && senderDomain !== orgDomain && senderDomain.includes(orgDomain.split('.')[0]))
    flags.push({ label: 'Look-alike sender domain', detail: `"${senderDomain}" imitates ${orgDomain}`, weight: 0.3 });
  if (/(gmail|yahoo|outlook|hotmail)\.com$/.test(senderDomain) && /(ceo|director|manager|hr|payroll|it)/i.test(sender + text))
    flags.push({ label: 'Authority from free email', detail: 'Executive/department request from a personal mailbox', weight: 0.25 });
  if (URGENT.test(text)) flags.push({ label: 'Urgency / pressure', detail: 'Time pressure or threats', weight: 0.2 });
  if (CRED.test(text)) flags.push({ label: 'Credential request', detail: 'Asks you to sign in or confirm details', weight: 0.2 });
  if (MONEY.test(text)) flags.push({ label: 'Money / payment', detail: 'Mentions payments, gift cards or transfers', weight: 0.15 });
  if (SECRECY.test(text)) flags.push({ label: 'Secrecy', detail: 'Asks to keep it quiet', weight: 0.2 });
  if (GENERIC.test(text)) flags.push({ label: 'Generic greeting', detail: 'Not addressed to you by name', weight: 0.1 });
  const u = url || (text.match(/https?:\/\/\S+/) || [''])[0];
  if (u) {
    if (/https?:\/\/\d+\.\d+\.\d+\.\d+/.test(u)) flags.push({ label: 'IP-address link', detail: u, weight: 0.3 });
    if (/^http:\/\//.test(u)) flags.push({ label: 'Unencrypted link', detail: 'Uses http:// instead of https://', weight: 0.1 });
    if (/\.(info|xyz|top|click|zip|co)(\/|$)/.test(u)) flags.push({ label: 'Risky top-level domain', detail: u, weight: 0.15 });
    try {
      const host = new URL(u).hostname;
      if (host.includes(orgDomain) && !host.endsWith(orgDomain))
        flags.push({ label: 'Subdomain trick', detail: `${host} is not owned by ${orgDomain}`, weight: 0.35 });
    } catch { /* ignore */ }
  }
  if (/\.(docm|xlsm|zip|exe|js|iso|html?)\b/i.test(text + u))
    flags.push({ label: 'Risky attachment type', detail: 'Macro/executable/archive file', weight: 0.25 });
  const p = Math.min(0.98, 0.05 + flags.reduce((s, f) => s + f.weight, 0));
  return { probability: +p.toFixed(3), flags };
}

export async function analyzeEmail(input) {
  const ml = await callMl('/analyze', input);
  const h = heuristicAnalyze(input);
  if (ml) {
    // Blend text model with explainable rule signals.
    const prob = +(0.6 * ml.probability + 0.4 * h.probability).toFixed(3);
    return { probability: prob, model_probability: ml.probability, top_terms: ml.top_terms || [], flags: h.flags, engine: 'ml+rules' };
  }
  return { ...h, top_terms: [], engine: 'rules' };
}
