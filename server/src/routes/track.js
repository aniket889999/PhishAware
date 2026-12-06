// Token-based tracking endpoints (no login needed, like a real email link).
// SAFETY: the simulated login page NEVER transmits what the user types. Only the fact
// that a submission happened is recorded — no credentials are collected or stored.
import { Router } from 'express';
import { get, parseJson } from '../db.js';
import { recordAction, personalize } from '../lib/sim.js';

const r = Router();
const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

const byToken = (token) => get(`SELECT e.*, t.name template_name, t.sender_name, t.sender_email, t.subject, t.landing_type, t.red_flags,
  t.category, t.display_url, t.link_text, t.difficulty, u.name user_name, u.department user_department
  FROM emails e JOIN templates t ON t.id=e.template_id JOIN users u ON u.id=e.user_id WHERE e.token=?`, token);

r.get('/:token/open.gif', (req, res) => {
  const e = byToken(req.params.token);
  if (e) recordAction(e, 'opened', undefined, { via: 'pixel' });
  res.set('Content-Type', 'image/gif').set('Cache-Control', 'no-store').send(PIXEL);
});

r.post('/:token/click', (req, res) => {
  const e = byToken(req.params.token);
  if (!e) return res.status(404).json({ error: 'Invalid link' });
  if (!e.is_phish) return res.json({ phish: false, landing_type: 'none', display_url: e.display_url });
  recordAction(e, 'clicked', undefined, { ua: (req.headers['user-agent'] || '').slice(0, 120) });
  res.json({ phish: true, landing_type: e.landing_type, brand: e.sender_name, display_url: e.display_url, link_text: e.link_text });
});

r.post('/:token/submit', (req, res) => {
  const e = byToken(req.params.token);
  if (!e || !e.is_phish) return res.status(404).json({ error: 'Invalid link' });
  // Intentionally ignore req.body — nothing typed is stored.
  recordAction(get('SELECT * FROM emails WHERE id=?', e.id), 'submitted');
  res.json({ ok: true });
});

r.get('/:token/lesson', (req, res) => {
  const e = byToken(req.params.token);
  if (!e || !e.is_phish || !e.clicked_at) return res.status(404).json({ error: 'Lesson not available' });
  res.json({
    template: e.template_name, category: e.category, difficulty: e.difficulty,
    sender_name: e.sender_name, sender_email: e.sender_email, subject: personalize(e.subject, { name: e.user_name, department: e.user_department }), display_url: e.display_url,
    submitted: !!e.submitted_at, red_flags: parseJson(e.red_flags, []),
  });
});

export default r;
