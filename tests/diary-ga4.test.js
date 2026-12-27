// B14c294: the diary shell loads consent.js once, and GA never gets sign-in tokens. node tests/diary-ga4.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
assert.strictEqual(read('travel-diary.html').split('src="/static/consent.js"').length - 1, 1);
const js = read('static/consent.js');
const src = js.slice(js.indexOf('var SECRET'), js.indexOf('function load()'));
const clean = new Function(src + 'return cleanUrl;')();
const b = 'https://nomadswipe.com/travel-diary';
assert.strictEqual(clean(b + '#access_token=a&refresh_token=r&type=magiclink'), b);
assert.strictEqual(clean(b + '?code=abc&utm_source=x'), b + '?utm_source=x');
assert.strictEqual(clean(b + '?refresh_token=r&access_token=a'), b);
assert.strictEqual(clean(b + '#day-2'), b + '#day-2');
// B774c70: the trip token and match code in the path never reach GA.
const o = 'https://nomadswipe.com';
assert.strictEqual(clean(o + '/t/abcdefgh12?utm_source=x&join=s3cret'), o + '/t/?utm_source=x');
assert.strictEqual(clean(o + '/pt/t/abcdefgh12/'), o + '/pt/t/');
assert.strictEqual(clean(o + '/m/abcdef0123'), o + '/m/');
assert.strictEqual(clean(o + '/trip-card/lisbon'), o + '/trip-card/lisbon');
// A city link can hold what a visitor typed on the home page.
assert.strictEqual(clean(o + '/travel-diary?city=someone&utm_source=x'), o + '/travel-diary?utm_source=x');
assert.strictEqual(clean(o + '/discover?city=lisbon'), o + '/discover?city=lisbon');
// Trip links load no GA at all, even for a visitor who accepted elsewhere: the Play link holds the trip token.
const scripts = (pathname) => {
  const added = [], el = () => ({ style: { setProperty() {}, removeProperty() {} }, classList: { add() {}, remove() {} }, setAttribute() {}, appendChild() {} });
  const document = { documentElement: el(), head: { appendChild: (s) => added.push(String(s.src || '')) }, body: el(), cookie: '', referrer: '', readyState: 'complete',
    createElement: el, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
  const window = { addEventListener() {} };
  new Function('window', 'document', 'location', 'localStorage', 'navigator', js)(window, document, { pathname, href: o + pathname, hostname: 'nomadswipe.com' },
    { getItem: () => 'granted', setItem() {} }, { language: 'en', userAgent: '' });
  return added.filter((s) => s.includes('googletagmanager')).length;
};
for (const p of ['/t/abcdefgh12', '/pt/t/abcdefgh12', '/es/t/abcdefgh12']) assert.strictEqual(scripts(p), 0, p);
for (const p of ['/', '/travel-diary', '/trip-card/lisbon', '/tools/x']) assert.strictEqual(scripts(p), 1, p);
console.log('diary-ga4 ok');
