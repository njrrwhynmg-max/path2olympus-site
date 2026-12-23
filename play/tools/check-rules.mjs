// Usage: node tools/check-rules.mjs path/to/server/rules.mjs
// Exits 1 if the web copy of the rules isn't byte-for-byte the server's.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const server = process.argv[2];
if (!server) { console.error('Give the path to the server rules.mjs'); process.exit(2); }
const web = fileURLToPath(new URL('../js/rules.mjs', import.meta.url));
const hash = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const version = (p) => (readFileSync(p, 'utf8').match(/RULES_VERSION\s*=\s*(\d+)/) || [])[1];
const [a, b] = [hash(web), hash(server)];
console.log(`web    v${version(web)} ${a}\nserver v${version(server)} ${b}`);
if (a !== b) { console.error('The web rules differ from the server. Copy the server file over js/rules.mjs.'); process.exit(1); }
console.log('Rules match.');
