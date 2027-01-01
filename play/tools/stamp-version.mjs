// Run before each publish: node tools/stamp-version.mjs [version]
// Gives this copy of the page a new version (default: the UTC date and time, like 2027-01-01.2130) and writes it to
// js/version.js (what the page runs), version.json (what open pages compare against) and index.html, where the
// stylesheet, app.js and, through the import map, every module and the Supabase library get ?v=<version> on their
// address. A new address can't come from the browser's cache, so one reload always gets one whole version.
import fs from 'node:fs';
import path from 'node:path';

const PLAY = path.resolve(import.meta.dirname, '..');
const now = new Date().toISOString();
const version = process.argv[2] || `${now.slice(0, 10)}.${now.slice(11, 13)}${now.slice(14, 16)}`;
if (!/^[\w.-]{1,40}$/.test(version)) throw new Error('A version is letters, digits, dots and dashes');

const files = [...fs.readdirSync(path.join(PLAY, 'js')).filter((f) => /\.m?js$/.test(f)).map((f) => `js/${f}`),
  ...fs.readdirSync(path.join(PLAY, 'vendor')).filter((f) => f.endsWith('.js')).map((f) => `vendor/${f}`)].sort();
const map = { imports: Object.fromEntries(files.map((f) => [`./${f}`, `./${f}?v=${version}`])) };

const block = `<!-- files:start (written by tools/stamp-version.mjs) -->
<link rel="stylesheet" href="css/app.css?v=${version}">
<script type="importmap">
${JSON.stringify(map, null, 1)}
</script>
<!-- files:end -->`;

const htmlPath = path.join(PLAY, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const marked = /<!-- files:start[\s\S]*?<!-- files:end -->/;
if (!marked.test(html)) throw new Error('index.html has no files:start / files:end block');
fs.writeFileSync(htmlPath, html.replace(marked, block).replace(/<script type="module" src="js\/app\.js[^"]*"><\/script>/, `<script type="module" src="js/app.js?v=${version}"></script>`));
fs.writeFileSync(path.join(PLAY, 'js/version.js'), `// Written by tools/stamp-version.mjs. The version of the page this browser is running.\nexport const VERSION = '${version}';\n`);
fs.writeFileSync(path.join(PLAY, 'version.json'), JSON.stringify({ version }) + '\n');
console.log(`Stamped ${version}: ${files.length} scripts, the stylesheet and index.html`);
