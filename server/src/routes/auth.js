import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { get } from '../db.js';
import { signToken, requireAuth } from '../lib/auth.js';
import { validate, EMAIL_RE } from '../lib/validate.js';
import { audit } from '../lib/sim.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false });
// Equalise timing for unknown emails so attackers cannot enumerate accounts.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

r.post('/login', limiter, (req, res) => {
  const { email, password } = validate(req.body, {
    email: { type: 'string', required: true, max: 254, pattern: EMAIL_RE, label: 'Email' },
    password: { type: 'string', required: true, max: 200, label: 'Password' },
  });
  const u = get('SELECT * FROM users WHERE email = ?', email.toLowerCase());
  const ok = bcrypt.compareSync(password, u ? u.password_hash : DUMMY_HASH);
  if (!u || !ok) {
    audit(u?.id ?? null, 'auth.login_failed', { email: email.toLowerCase().slice(0, 80), ip: req.ip });
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  audit(u.id, 'auth.login', { ip: req.ip });
  const { password_hash, ...user } = u;
  res.json({ token: signToken(u), user });
});

r.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

export default r;
