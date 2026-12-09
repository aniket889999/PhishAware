#!/usr/bin/env node
// Cross-platform Python launcher used by the npm scripts.
// Windows usually provides `py` (the Python launcher) or `python`; macOS/Linux provide `python3`.
// Usage: node scripts/py.mjs <args passed to python>
import { spawnSync, spawn } from 'node:child_process';

const candidates = process.platform === 'win32'
  ? [['py', ['-3']], ['python', []], ['python3', []]]
  : [['python3', []], ['python', []]];

function findPython() {
  for (const [cmd, pre] of candidates) {
    const r = spawnSync(cmd, [...pre, '-c', 'import sys; print(sys.version_info[:2] >= (3, 10))'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim() === 'True') return [cmd, pre];
  }
  return null;
}

const found = findPython();
if (!found) {
  console.error('Python 3.10 or newer was not found. Install it from https://www.python.org/downloads/ ' +
    '(on Windows tick "Add python.exe to PATH"), then open a new terminal and try again.');
  process.exit(1);
}
const [cmd, pre] = found;
const child = spawn(cmd, [...pre, ...process.argv.slice(2)], { stdio: 'inherit' });
child.on('exit', (code, signal) => process.exit(signal ? 1 : code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
