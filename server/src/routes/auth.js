import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { get } from '../db.js';
import { signToken, requireAuth } from '../lib/auth.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false });

r.post('/login', limiter, (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
  const u = get('SELECT * FROM users WHERE email = ?', String(email).toLowerCase().trim());
  if (!u || !bcrypt.compareSync(String(password), u.password_hash)) return res.status(401).json({ error: 'Invalid email or password' });
  const { password_hash, ...user } = u;
  res.json({ token: signToken(u), user });
});

r.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

export default r;
