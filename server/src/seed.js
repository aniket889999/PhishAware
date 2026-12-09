// Seeds a realistic demo organisation: 1 admin, 24 employees, templates, training,
// 5 historical campaigns showing improvement over time, and 1 live campaign.
import bcrypt from 'bcryptjs';
import { db, DB_PATH, migrate, run, get, all, tx } from './db.js';
import { TEMPLATES, MODULES, EMPLOYEES } from './lib/content.js';
import { newToken, logEvent, recordAction, launchCampaign } from './lib/sim.js';

// Keeps built-in templates and training modules up to date without touching user data:
// modules are upserted by slug, built-in templates are inserted when missing (matched by name)
// and their weakness tags refreshed. Admin-created templates are never modified.
export function syncContent() {
  tx(() => {
    for (const t of TEMPLATES) {
      const ex = get('SELECT id FROM templates WHERE name=?', t.name);
      if (ex) { run('UPDATE templates SET tags=? WHERE id=?', JSON.stringify(t.tags || []), ex.id); continue; }
      run(`INSERT INTO templates (name,category,difficulty,is_phish,sender_name,sender_email,subject,body,link_text,display_url,landing_type,red_flags,tags)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        t.name, t.category, t.difficulty, t.is_phish ?? 1, t.sender_name, t.sender_email, t.subject, t.body,
        t.link_text, t.display_url, t.landing_type, JSON.stringify(t.red_flags), JSON.stringify(t.tags || []));
    }
    for (const m of MODULES) {
      run(`INSERT INTO modules (slug,title,summary,level,duration_min,icon,sections,quiz,objectives,warning_signs,example,position)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
           ON CONFLICT(slug) DO UPDATE SET title=excluded.title, summary=excluded.summary, level=excluded.level,
             duration_min=excluded.duration_min, icon=excluded.icon, sections=excluded.sections, quiz=excluded.quiz,
             objectives=excluded.objectives, warning_signs=excluded.warning_signs, example=excluded.example, position=excluded.position`,
        m.slug, m.title, m.summary, m.level, m.duration_min, m.icon, JSON.stringify(m.sections), JSON.stringify(m.quiz),
        JSON.stringify(m.objectives || []), JSON.stringify(m.warning_signs || []), m.example || null, m.position || 0);
    }
  });
}

export function seed({ reset = false } = {}) {
  if (reset) {
    db.exec(`DROP TABLE IF EXISTS audit_log; DROP TABLE IF EXISTS progress; DROP TABLE IF EXISTS events;
             DROP TABLE IF EXISTS emails; DROP TABLE IF EXISTS campaigns; DROP TABLE IF EXISTS modules;
             DROP TABLE IF EXISTS templates; DROP TABLE IF EXISTS users;`);
  }
  migrate();
  if (get('SELECT COUNT(*) n FROM users').n > 0) return false;

  // Deterministic RNG so the demo looks the same on every machine.
  let s = 42;
  const rng = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);

  const adminHash = bcrypt.hashSync('Admin@123', 10);
  const empHash = bcrypt.hashSync('Password@123', 10);

  tx(() => {
    run("INSERT INTO users (name,email,password_hash,role,department,title) VALUES (?,?,?,?,?,?)",
      'Security Admin', 'admin@acme-corp.com', adminHash, 'admin', 'IT Security', 'Security Awareness Lead');
    for (const [name, dept, title] of EMPLOYEES) {
      const email = name.toLowerCase().replace(/\s+/g, '.') + '@acme-corp.com';
      run('INSERT INTO users (name,email,password_hash,role,department,title) VALUES (?,?,?,?,?,?)', name, email, empHash, 'employee', dept, title);
    }
  });
  syncContent();

  const employees = all("SELECT id, name FROM users WHERE role='employee'");
  const tpl = (name) => get('SELECT * FROM templates WHERE name=?', name);
  // Per-person susceptibility: a few habitual clickers, most average, some vigilant.
  const propensity = new Map(employees.map((e, i) => [e.id, i % 7 === 0 ? 0.75 : i % 5 === 0 ? 0.08 : 0.25 + rng() * 0.35]));
  const daysAgo = (d, h = 10) => { const x = new Date(); x.setDate(x.getDate() - d); x.setHours(h, 0, 0, 0); return x.toISOString(); };

  const history = [
    { name: 'Baseline: Password Expiry', t: 'Password Expiry Notice', d: 150, lift: 1.55 },
    { name: 'Q3 Parcel Scam Wave', t: 'Parcel Delivery Failed', d: 120, lift: 1.2 },
    { name: 'Finance BEC Drill', t: 'CEO Gift Card Request', d: 90, lift: 0.95, dept: 'Finance' },
    { name: 'Shared Doc Lure', t: 'Shared Document — SignFlow', d: 60, lift: 0.7 },
    { name: 'Security Alert Spoof', t: 'Security Alert — Unusual Sign-in', d: 30, lift: 0.45 },
  ];

  const admin = get("SELECT id FROM users WHERE role='admin'");
  tx(() => {
    for (const h of history) {
      const t = tpl(h.t);
      const r = run(`INSERT INTO campaigns (name, description, template_id, target_department, status, created_by, created_at) VALUES (?,?,?,?, 'draft', ?, ?)`,
        h.name, `Historical simulation using "${t.name}".`, t.id, h.dept || null, admin.id, daysAgo(h.d + 2));
      const cid = Number(r.lastInsertRowid);
      launchCampaign(cid, daysAgo(h.d, 9));
      const emails = all('SELECT * FROM emails WHERE campaign_id=?', cid);
      const start = new Date(daysAgo(h.d, 9)).getTime();
      const ts = (m) => new Date(start + m * 60000).toISOString();
      const launchAt = daysAgo(h.d, 9);
      for (const e of emails) {
        // Employees who completed training before this launch are noticeably less likely to click.
        const trained = get("SELECT COUNT(*) n FROM progress WHERE user_id=? AND status='completed' AND completed_at <= ?", e.user_id, launchAt).n;
        const p = Math.min(0.9, propensity.get(e.user_id) * h.lift * (trained ? 0.6 : 1));
        if (rng() < 0.85) {
          const tOpen = 3 + rng() * 900;
          let cur = recordAction(e, 'opened', ts(tOpen));
          if (rng() < p) {
            cur = recordAction(cur, 'clicked', ts(tOpen + 0.2 + rng() * 3));
            if (t.landing_type === 'credential' && rng() < 0.55) recordAction(cur, 'submitted', ts(tOpen + 2 + rng() * 2));
          } else if (rng() < Math.max(0.08, 0.6 - h.lift * 0.35)) {
            recordAction(cur, 'reported', ts(tOpen + 1 + rng() * 30));
          }
        }
      }
      run("UPDATE campaigns SET status='completed', completed_at=? WHERE id=?", daysAgo(h.d - 7), cid);
      // Roughly two thirds of employees finish remediation 2–12 days after it is assigned.
      for (const pr of all("SELECT * FROM progress WHERE status != 'completed' AND assigned_at >= ?", launchAt)) {
        if (rng() < 0.65) {
          const done = new Date(new Date(pr.assigned_at).getTime() + (2 + rng() * 10) * 86400000).toISOString();
          // Completion requires a passing quiz (≥ 70%); a failed first try becomes a second attempt.
          const first = 60 + rng() * 40;
          run("UPDATE progress SET status='completed', score=?, attempts=?, completed_at=? WHERE user_id=? AND module_id=?",
            first < 70 ? Math.round(70 + (first - 60) * 3) : Math.round(first), first < 70 ? 2 : 1, done, pr.user_id, pr.module_id);
        }
      }
    }

    // Legitimate decoys in every inbox — reporting these counts as a false positive.
    const legit = all('SELECT * FROM templates WHERE is_phish = 0');
    for (const e of employees) {
      legit.forEach((t, i) => {
        const at = daysAgo(1 + i * 3, 8 + i);
        const r = run('INSERT INTO emails (token, campaign_id, template_id, user_id, is_phish, sent_at, opened_at) VALUES (?,?,?,?,?,?,?)',
          newToken(), null, t.id, e.id, 0, at, i > 0 ? at : null);
        logEvent({ emailId: Number(r.lastInsertRowid), userId: e.id, type: 'sent', at });
      });
    }

    // Some of the still-open training is under way.
    for (const p of all("SELECT * FROM progress WHERE status='assigned'")) {
      if (rng() < 0.4) run("UPDATE progress SET status='in_progress' WHERE user_id=? AND module_id=?", p.user_id, p.module_id);
    }
    // Everyone gets the onboarding module.
    const core = get("SELECT id FROM modules WHERE slug='reporting-response'");
    for (const e of employees) {
      run(`INSERT OR IGNORE INTO progress (user_id, module_id, status, assigned_reason, assigned_at) VALUES (?,?, 'assigned', 'Annual security awareness requirement', ?)`, e.id, core.id, daysAgo(10));
    }
  });

  // A live campaign the demo employee can interact with.
  const live = tpl('Payroll Bank Details Update');
  const lr = run(`INSERT INTO campaigns (name, description, template_id, status, created_by) VALUES (?,?,?, 'draft', ?)`,
    'December Payroll Phish (Live)', 'End-of-year payroll pretext — high difficulty.', live.id, admin.id);
  const liveId = Number(lr.lastInsertRowid);
  launchCampaign(liveId, daysAgo(0, 8));
  const demo = get("SELECT id FROM users WHERE email='aarav.sharma@acme-corp.com'");
  tx(() => {
    const start = new Date(daysAgo(0, 8)).getTime();
    for (const e of all('SELECT * FROM emails WHERE campaign_id=? AND user_id != ?', liveId, demo.id)) {
      if (rng() < 0.55) {
        let cur = recordAction(e, 'opened', new Date(start + rng() * 90 * 60000).toISOString());
        const p = propensity.get(e.user_id) * 0.6;
        if (rng() < p) cur = recordAction(cur, 'clicked', new Date(new Date(cur.opened_at).getTime() + 60000).toISOString());
        else if (rng() < 0.45) recordAction(cur, 'reported', new Date(new Date(cur.opened_at).getTime() + 120000).toISOString());
      }
    }
  });

  // A ready-to-launch adaptive campaign: each employee gets a lure matched to their level.
  run(`INSERT INTO campaigns (name, description, template_id, status, adaptive, created_by) VALUES (?,?,?, 'draft', 1, ?)`,
    'January Adaptive Simulation', 'Per-employee difficulty chosen from recent performance (Beginner / Intermediate / Advanced).',
    tpl('Parcel Delivery Failed').id, admin.id);
  return true;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seed({ reset: true });
  console.log('Seeded demo data into', DB_PATH);
  console.log('  Admin:    admin@acme-corp.com / Admin@123');
  console.log('  Employee: aarav.sharma@acme-corp.com / Password@123');
}
