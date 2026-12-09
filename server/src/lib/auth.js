import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { get, run } from '../db.js';

// No hard-coded secret. Production refuses to start without JWT_SECRET; in development a
// random per-process secret is generated (sessions end when the server restarts).
export let SECRET_SOURCE = 'environment';
function loadSecret() {
  const s = process.env.JWT_SECRET;
  if (s && s.length >= 32) return s;
  SECRET_SOURCE = 'random (development)';
  if (process.env.NODE_ENV === 'production') {
    console.error('FATAL: JWT_SECRET must be set (at least 32 characters) in production.');
    process.exit(1);
  }
  if (s) console.warn('[security] JWT_SECRET is shorter than 32 characters; using a random secret instead.');
  else console.warn('[security] JWT_SECRET not set; using a random development secret. Copy .env.example to .env.');
  return crypto.randomBytes(48).toString('hex');
}
const JWT_SECRET = loadSecret();

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: '12h', algorithm: 'HS256' });
}

export function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    const user = get('SELECT id, name, email, role, department, title FROM users WHERE id = ?', payload.sub);
    if (!user) return res.status(401).json({ error: 'User no longer exists' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export const requireRole = (role) => (req, res, next) => {
  if (req.user?.role === role) return next();
  console.warn(`[security] forbidden: user ${req.user?.id} (${req.user?.role}) -> ${req.method} ${req.originalUrl}`);
  try { run('INSERT INTO audit_log (actor_id, action, detail) VALUES (?,?,?)', req.user?.id ?? null, 'access.denied', JSON.stringify({ path: `${req.method} ${req.originalUrl}`.slice(0, 200) })); } catch { /* logging must never break the request */ }
  res.status(403).json({ error: 'Forbidden' });
};
