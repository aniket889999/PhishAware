import { Router } from 'express';
import { requireAuth } from '../lib/auth.js';
import { analyzeEmail, getMlStatus } from '../lib/risk.js';

const r = Router();
r.use(requireAuth);

r.post('/analyze', async (req, res) => {
  const { sender = '', subject = '', body = '', url = '' } = req.body || {};
  if (!(subject + body).trim()) return res.status(400).json({ error: 'Paste at least a subject or body' });
  const out = await analyzeEmail({ sender: String(sender).slice(0, 300), subject: String(subject).slice(0, 500), body: String(body).slice(0, 10000), url: String(url).slice(0, 500) });
  const p = out.probability;
  res.json({ ...out, verdict: p >= 0.65 ? 'Likely phishing' : p >= 0.35 ? 'Suspicious' : 'Likely safe' });
});

r.get('/ml-status', (_req, res) => res.json({ engine: getMlStatus() ? 'online' : 'fallback' }));

export default r;
