const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const html = fs.readFileSync(__dirname + '/../404.html', 'utf8');

test('404 stays noindex and hands off to the app and tools', () => {
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.match(html, /href="\/go\/ios\/[^"]*"/);
  assert.match(html, /href="\/go\/play\/[^"]*"/);
  assert.match(html, /src="\/static\/ns\/cta\.js"/);
  for (const p of ['/get', '/trip-card/', '/schengen-calculator.html', '/passport-validity.html', '/tourist-tax.html']) {
    assert.ok(html.includes('href="' + p + '"'), p);
  }
  for (const m of html.matchAll(/href="(\/[a-z0-9-]+(?:\.html|\/)?)"/g)) {
    const f = m[1] === '/get' ? '/get.html' : m[1].endsWith('/') ? m[1] + 'index.html' : m[1];
    assert.ok(fs.existsSync(__dirname + '/..' + f), 'missing ' + m[1]);
  }
});
