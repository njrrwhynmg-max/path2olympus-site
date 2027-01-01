// The version stamp: index.html, version.json and js/version.js name the same version, and every script the page
// loads gets it on its address, so a reload can never mix files from two versions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { VERSION } from '../js/version.js';

const PLAY = path.resolve(import.meta.dirname, '..');
const html = fs.readFileSync(path.join(PLAY, 'index.html'), 'utf8');

test('version.json, js/version.js and index.html agree', () => {
  assert.equal(JSON.parse(fs.readFileSync(path.join(PLAY, 'version.json'), 'utf8')).version, VERSION);
  assert.ok(html.includes(`src="js/app.js?v=${VERSION}"`), 'app.js has the version on its address');
  assert.ok(html.includes(`href="css/app.css?v=${VERSION}"`), 'so does the stylesheet');
});

test('the import map gives every script the version, and comes before app.js', () => {
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const files = [...fs.readdirSync(path.join(PLAY, 'js')).map((f) => `js/${f}`), ...fs.readdirSync(path.join(PLAY, 'vendor')).map((f) => `vendor/${f}`)].filter((f) => /\.m?js$/.test(f));
  for (const f of files) assert.equal(map[`./${f}`], `./${f}?v=${VERSION}`, f);
  assert.ok(html.indexOf('type="importmap"') < html.indexOf('type="module"'));
});
