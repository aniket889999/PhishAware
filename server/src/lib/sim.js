import crypto from 'node:crypto';
import { all, get, run, tx, nowIso } from '../db.js';

export const newToken = () => crypto.randomBytes(12).toString('base64url');

export function logEvent({ emailId = null, userId, campaignId = null, type, meta = null, at = nowIso() }) {
  run('INSERT INTO events (email_id, user_id, campaign_id, type, meta, created_at) VALUES (?,?,?,?,?,?)',
    emailId, userId, campaignId, type, meta ? JSON.stringify(meta) : null, at);
}

export function audit(actorId, action, detail) {
  run('INSERT INTO audit_log (actor_id, action, detail) VALUES (?,?,?)', actorId, action, detail ? JSON.stringify(detail) : null);
}

// Which training module best addresses a template category.
const CATEGORY_MODULE = {
  'Credential Harvesting': 'credential-safety',
  'Business Email Compromise': 'bec-ceo-fraud',
  'Malicious Link': 'url-forensics',
  'Malicious Attachment': 'attachments-malware',
};

export function assignTraining(userId, slug, reason) {
  const m = get('SELECT id FROM modules WHERE slug = ?', slug);
  if (!m) return false;
  const existing = get('SELECT status FROM progress WHERE user_id=? AND module_id=?', userId, m.id);
  if (existing && existing.status !== 'completed') return false;
  run(`INSERT INTO progress (user_id, module_id, status, assigned_reason, assigned_at) VALUES (?,?, 'assigned', ?, datetime('now'))
       ON CONFLICT(user_id, module_id) DO UPDATE SET status='assigned', assigned_reason=excluded.assigned_reason, assigned_at=excluded.assigned_at, completed_at=NULL`,
    userId, m.id, reason);
  return true;
}

export function campaignTargets(c) {
  return c.target_department
    ? all("SELECT id FROM users WHERE role='employee' AND department = ?", c.target_department)
    : all("SELECT id FROM users WHERE role='employee'");
}

export function launchCampaign(campaignId, at = nowIso()) {
  const c = get('SELECT * FROM campaigns WHERE id = ?', campaignId);
  if (!c) throw new Error('Campaign not found');
  if (c.status === 'active' || c.status === 'completed') throw new Error('Campaign already launched');
  const tpl = get('SELECT is_phish FROM templates WHERE id = ?', c.template_id);
  const targets = campaignTargets(c);
  if (!targets.length) throw new Error('No employees match the campaign target');
  return tx(() => {
    for (const t of targets) {
      const token = newToken();
      const r = run('INSERT INTO emails (token, campaign_id, template_id, user_id, is_phish, sent_at) VALUES (?,?,?,?,?,?)',
        token, c.id, c.template_id, t.id, tpl.is_phish, at);
      logEvent({ emailId: Number(r.lastInsertRowid), userId: t.id, campaignId: c.id, type: 'sent', at });
    }
    run("UPDATE campaigns SET status='active', launched_at=? WHERE id=?", at, c.id);
    return targets.length;
  });
}

const COL = { opened: 'opened_at', clicked: 'clicked_at', submitted: 'submitted_at', reported: 'reported_at', deleted: 'deleted_at' };

// Records an interaction once (idempotent per type). Returns the updated email row.
export function recordAction(email, type, at = nowIso(), meta = null) {
  const col = COL[type];
  if (!col) throw new Error('bad action');
  if (email[col]) return email;
  run(`UPDATE emails SET ${col} = ? WHERE id = ?`, at, email.id);
  // a click implies an open; a submission implies a click
  if (type === 'clicked' && !email.opened_at) run('UPDATE emails SET opened_at=? WHERE id=?', at, email.id);
  if (type === 'submitted' && !email.clicked_at) run('UPDATE emails SET clicked_at=?, opened_at=COALESCE(opened_at, ?) WHERE id=?', at, at, email.id);
  logEvent({ emailId: email.id, userId: email.user_id, campaignId: email.campaign_id, type, meta, at });

  const c = email.campaign_id ? get('SELECT auto_assign_training FROM campaigns WHERE id=?', email.campaign_id) : null;
  if (email.is_phish && (type === 'clicked' || type === 'submitted') && (c?.auto_assign_training ?? 1)) {
    const tpl = get('SELECT category, name FROM templates WHERE id=?', email.template_id);
    const slug = CATEGORY_MODULE[tpl?.category] || 'phishing-101';
    assignTraining(email.user_id, slug, `Auto-assigned after ${type === 'submitted' ? 'submitting data on' : 'clicking'} "${tpl?.name}"`);
    assignTraining(email.user_id, 'phishing-101', 'Core refresher after a simulation failure');
  }
  return get('SELECT * FROM emails WHERE id=?', email.id);
}

// Demo helper: simulates realistic employee behaviour on an active campaign so evaluators
// can see analytics populate without logging in as 24 different people.
export function simulateResponses(campaignId, rng = Math.random) {
  const c = get('SELECT c.*, t.difficulty FROM campaigns c JOIN templates t ON t.id=c.template_id WHERE c.id=?', campaignId);
  if (!c || c.status !== 'active') throw new Error('Campaign must be active');
  const emails = all('SELECT * FROM emails WHERE campaign_id = ?', campaignId);
  const start = new Date(c.launched_at || nowIso()).getTime();
  let n = 0;
  tx(() => {
    for (const e of emails) {
      if (e.opened_at || e.reported_at) continue;
      // Personal propensity derived from history keeps behaviour consistent per person.
      const hist = get('SELECT COUNT(*) n, SUM(clicked_at IS NOT NULL) c FROM emails WHERE user_id=? AND is_phish=1 AND campaign_id != ?', e.user_id, campaignId);
      const base = hist.n ? (hist.c + 1) / (hist.n + 2) : 0.3;
      const pClick = Math.min(0.85, base * (0.7 + 0.25 * c.difficulty));
      const ts = (mins) => new Date(start + mins * 60000).toISOString();
      const r = rng();
      if (r < 0.82) {
        const tOpen = 5 + rng() * 600;
        recordAction(e, 'opened', ts(tOpen));
        const fresh = get('SELECT * FROM emails WHERE id=?', e.id);
        if (rng() < pClick) {
          const after = recordAction(fresh, 'clicked', ts(tOpen + 0.3 + rng() * 4));
          if (rng() < 0.5) recordAction(after, 'submitted', ts(tOpen + 2 + rng() * 3));
        } else if (rng() < 0.55) {
          recordAction(fresh, 'reported', ts(tOpen + 1 + rng() * 20));
        }
      }
      n++;
    }
  });
  return n;
}
