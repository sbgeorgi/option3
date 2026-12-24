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

// B517d5f: the fonts are cut to the weights the pages use (Inter 400-700, Newsreader 500-600)
test('every page asks for the cut fonts, and they stay small', () => {
  const stale = pages.filter(f => /(inter|newsreader)-latin(-ext)?\.woff2/.test(read(f)));
  assert.deepStrictEqual(stale, [], 'pages still naming the full-range fonts');
  const size = f => fs.statSync(path.join(root, 'static/ns/fonts', f)).size;
  assert.ok(size('inter-latin-400-700.woff2') + size('newsreader-latin-500-600.woff2') < 76000);
  assert.ok(size('inter-latin-ext-400-700.woff2') + size('newsreader-latin-ext-500-600.woff2') < 86000);
});
