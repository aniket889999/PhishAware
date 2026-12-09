import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { seed, syncContent } from './seed.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import analyticsRoutes from './routes/analytics.js';
import employeeRoutes from './routes/employee.js';
import trackRoutes from './routes/track.js';
import toolRoutes from './routes/tools.js';

seed(); // creates schema + demo data on first run only
syncContent(); // upgrades built-in templates and modules on existing databases

const app = express();
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
    },
  },
}));

// CORS: only the configured front-end origin(s) may call the API from a browser.
const allowed = (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim());
app.use(cors({
  origin: (origin, cb) => cb(null, !origin || allowed.includes(origin)),
  methods: ['GET', 'POST', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 600,
}));
app.use(express.json({ limit: '200kb' }));

// Request id for correlating logs with error responses.
app.use((req, res, next) => { req.id = crypto.randomUUID().slice(0, 8); res.setHeader('X-Request-Id', req.id); next(); });
if (process.env.NODE_ENV !== 'test') {
  morgan.token('id', (req) => req.id);
  app.use(morgan(':id :method :url :status :response-time ms'));
}

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'phishaware-api' }));
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin', analyticsRoutes);
app.use('/api/me', employeeRoutes);
app.use('/api/track', trackRoutes);
app.use('/api/tools', toolRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// Serve the built React app in production.
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// Central error handler: validation errors return their message; everything else is logged
// with the request id and returned as a generic 500 (no stack traces leak to clients).
app.use((err, req, res, _next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON body' });
  if (err.status === 400) return res.status(400).json({ error: err.message });
  console.error(`[error] ${req.id} ${req.method} ${req.originalUrl}:`, err);
  res.status(500).json({ error: 'Internal server error', request_id: req.id });
});

const PORT = Number(process.env.API_PORT) || 4000;
app.listen(PORT, () => console.log(`PhishAware API on http://localhost:${PORT}`));
