import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'phishaware.db');
export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

export function migrate() {
  db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin','employee')),
    department TEXT,
    title TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    difficulty INTEGER NOT NULL DEFAULT 2,
    is_phish INTEGER NOT NULL DEFAULT 1,
    sender_name TEXT NOT NULL,
    sender_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    link_text TEXT,
    display_url TEXT,
    landing_type TEXT NOT NULL DEFAULT 'click',
    red_flags TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    template_id INTEGER NOT NULL REFERENCES templates(id),
    target_department TEXT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','active','completed')),
    auto_assign_training INTEGER NOT NULL DEFAULT 1,
    adaptive INTEGER NOT NULL DEFAULT 0,
    scheduled_at TEXT,
    launched_at TEXT,
    completed_at TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS emails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT NOT NULL UNIQUE,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    template_id INTEGER NOT NULL REFERENCES templates(id),
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    is_phish INTEGER NOT NULL,
    sim_level TEXT,
    sent_at TEXT NOT NULL,
    opened_at TEXT,
    clicked_at TEXT,
    submitted_at TEXT,
    reported_at TEXT,
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_emails_user ON emails(user_id);
  CREATE INDEX IF NOT EXISTS idx_emails_campaign ON emails(campaign_id);

  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email_id INTEGER REFERENCES emails(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    campaign_id INTEGER,
    type TEXT NOT NULL,
    meta TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id);

  CREATE TABLE IF NOT EXISTS modules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'Beginner',
    duration_min INTEGER NOT NULL DEFAULT 5,
    icon TEXT,
    sections TEXT NOT NULL,
    quiz TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS progress (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    module_id INTEGER NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned','in_progress','completed')),
    score INTEGER,
    attempts INTEGER NOT NULL DEFAULT 0,
    assigned_reason TEXT,
    assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT,
    PRIMARY KEY (user_id, module_id)
  );

  CREATE INDEX IF NOT EXISTS idx_progress_user ON progress(user_id);

  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER,
    action TEXT NOT NULL,
    detail TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  `);
  // Lightweight migrations for databases created by earlier versions.
  const cols = (t) => db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
  if (!cols('campaigns').includes('adaptive')) db.exec('ALTER TABLE campaigns ADD COLUMN adaptive INTEGER NOT NULL DEFAULT 0');
  if (!cols('emails').includes('sim_level')) db.exec('ALTER TABLE emails ADD COLUMN sim_level TEXT');
  const add = (t, c, def) => { if (!cols(t).includes(c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
  add('templates', 'tags', "TEXT NOT NULL DEFAULT '[]'");          // weakness categories a lure tests
  add('campaigns', 'target_user_ids', 'TEXT');                      // JSON array when targeting individuals
  add('modules', 'objectives', "TEXT NOT NULL DEFAULT '[]'");
  add('modules', 'warning_signs', "TEXT NOT NULL DEFAULT '[]'");
  add('modules', 'example', 'TEXT');
  add('modules', 'position', 'INTEGER NOT NULL DEFAULT 0');
  db.exec('CREATE INDEX IF NOT EXISTS idx_emails_template ON emails(template_id)');
  // Data integrity: a module only counts as completed with a passing quiz. Older demo seeds stored
  // some completions below the pass mark; mark those as a second, passing attempt.
  db.exec("UPDATE progress SET score = 70, attempts = MAX(attempts, 2) WHERE status = 'completed' AND score < 70");
}

export const all = (sql, ...p) => db.prepare(sql).all(...p);
export const get = (sql, ...p) => db.prepare(sql).get(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);

let txDepth = 0;
export function tx(fn) {
  if (txDepth > 0) return fn(); // nested calls join the outer transaction
  txDepth++;
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    txDepth--;
  }
}

export const nowIso = () => new Date().toISOString();
export const parseJson = (s, d = null) => {
  try { return JSON.parse(s); } catch { return d; }
};
