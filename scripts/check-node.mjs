// Fails early with a clear message if Node.js is too old (node:sqlite and --env-file-if-exists need 22.9+).
const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 9)) {
  console.error(`PhishAware needs Node.js 22.9 or newer; this is ${process.versions.node}. Install the current LTS from https://nodejs.org/`);
  process.exit(1);
}
