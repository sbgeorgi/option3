// Page weight: what every page pulls down on a phone.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const pages = execFileSync('git', ['ls-files', '*.html', '*.css'], { cwd: root, encoding: 'utf8' })
  .split('\n').filter(f => f && !f.startsWith('_expo/'));

// Ba8b123: the demo card is about 139 CSS px on a phone, so it gets 420w; the 224px computer card may still take 600w
test('demo cards default to the 420w photo, and every one exists', () => {
  const js = read('static/ns/cta-demo.js');
  for (const [, s] of js.matchAll(/^\s*\["([a-z0-9-]+)",/gm)) assert.ok(fs.existsSync(path.join(root, `static/ns/photos/${s}-420.webp`)), s);
  assert.ok(js.includes(`src="' + ph + '-420.webp"`));
  assert.deepStrictEqual(pages.filter(f => /src="\/static\/ns\/photos\/[a-z-]+-600\.webp/.test(read(f))), []);
});

// Bb0e7a6: run the globe's own gate line against each kind of connection
test('the detailed map waits on a slow or data-saving link', () => {
  const js = read('static/ns/home/globe2.patched.js');
  const gate = js.match(/if \((!nc \|\|.*)\) wantDetail\(\);/)[1];
  const now = nc => Function('nc', 'return ' + gate)(nc);
  assert.ok(now(undefined) && now({ effectiveType: '4g' }));
  assert.ok(!now({ effectiveType: '3g' }) && !now({ effectiveType: '4g', saveData: true }));
  assert.match(js, /detail\.then\(function \(\) \{ return loadJSON\(base \+ 'vendor\/countries-50m\.json'\)/);
  for (const p of ['index.html', 'pt/index.html']) assert.ok(read(p).includes('dataset.auto) g.detail()'), p);
});

// B517d5f: the fonts are cut to the weights the pages use (Inter 400-700, Newsreader 500-600)
test('every page asks for the cut fonts, and they stay small', () => {
  const stale = pages.filter(f => /(inter|newsreader)-latin(-ext)?\.woff2/.test(read(f)));
  assert.deepStrictEqual(stale, [], 'pages still naming the full-range fonts');
  const size = f => fs.statSync(path.join(root, 'static/ns/fonts', f)).size;
  assert.ok(size('inter-latin-400-700.woff2') + size('newsreader-latin-500-600.woff2') < 76000);
  assert.ok(size('inter-latin-ext-400-700.woff2') + size('newsreader-latin-ext-500-600.woff2') < 86000);
});
