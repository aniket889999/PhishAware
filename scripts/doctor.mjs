// Environment check: `npm run doctor`. Prints what is installed and what is missing, with a fix for each.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m, fix) => { console.log(`  ✖ ${m}\n      → ${fix}`); problems++; };
let problems = 0;

console.log('PhishAware environment check\n');

const [maj, min] = process.versions.node.split('.').map(Number);
if (maj > 22 || (maj === 22 && min >= 9)) ok(`Node.js ${process.versions.node}`);
else bad(`Node.js ${process.versions.node} is too old`, 'Install Node.js 22.9+ from https://nodejs.org/');

const py = spawnSync(process.execPath, [path.join(root, 'scripts', 'py.mjs'), '-c',
  'import sys, flask, sklearn, pandas, numpy, joblib; print(sys.version.split()[0])'], { encoding: 'utf8' });
if (py.status === 0) ok(`Python ${py.stdout.trim()} with flask, scikit-learn, pandas, numpy, joblib`);
else bad('Python 3.10+ or an ML package is missing', 'Run `npm run setup` (see README → Troubleshooting on Windows)');

for (const dir of ['server', 'client']) {
  if (fs.existsSync(path.join(root, dir, 'node_modules'))) ok(`${dir} dependencies installed`);
  else bad(`${dir} dependencies missing`, 'Run `npm run setup`');
}

if (fs.existsSync(path.join(root, 'ml', 'models', 'metrics.json'))) ok('ML models trained');
else bad('ML models not trained', 'Run `npm run train`');

const env = path.join(root, '.env');
if (!fs.existsSync(env)) bad('.env not found', 'Copy .env.example to .env and add a JWT_SECRET (see README)');
else if (!/^JWT_SECRET=.{32,}$/m.test(fs.readFileSync(env, 'utf8'))) bad('JWT_SECRET missing or shorter than 32 characters', 'Add one with the command in README → Quick start');
else ok('.env with JWT_SECRET');

const free = (port) => new Promise((resolve) => {
  const s = net.createServer().once('error', () => resolve(false)).once('listening', () => s.close(() => resolve(true)));
  s.listen(port, '127.0.0.1');
});
for (const [port, what] of [[4000, 'API'], [5173, 'web'], [5001, 'ML']]) {
  if (await free(port)) ok(`port ${port} (${what}) is free`);
  else console.log(`  • port ${port} (${what}) is in use: fine if PhishAware is already running, otherwise close the other program`);
}

console.log(problems ? `\n${problems} problem(s) found.` : '\nAll good. Start with `npm run dev`.');
process.exit(problems ? 1 : 0);
