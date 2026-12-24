// node tests/stop-maps.test.js : link builders, UA order, escaping, and that both pages load the script before the app ask
const assert = require('assert'), fs = require('fs'), m = require('../static/ns/stop-maps.js');
const s = { name: '<b>Cafe "A"</b>', lat: 24.5, lng: '54.4' };
assert.strictEqual(m.appleUrl(s), 'https://maps.apple.com/?q=24.5,54.4');
assert.strictEqual(m.googleUrl(s), 'https://www.google.com/maps/search/?api=1&query=24.5,54.4');
assert.strictEqual(m.appleUrl({ lat: '', lng: 1 }), null);
assert.strictEqual(m.googleUrl({ lat: 91, lng: 0 }), null);
assert(m.appleFirst('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)') && m.appleFirst('Macintosh') && !m.appleFirst('Android 14'));
function fake() { const mk = () => ({ children: [], appendChild(c) { this.children.push(c); } }); global.document = { createElement: mk }; return mk(); }
{ const ul = fake(); ul.parentNode = {};                      // photo and type from places; only https photos
  const at = (name) => ({ name, lat: 1, lng: 2 });
  assert.strictEqual(m.render(ul, [at('A'), at('B')], '', [{ name: 'A', photo: 'https://x/a.jpg', category: 'art_museum' }, { name: 'B', photo: 'javascript:1' }]), 2);
  assert.strictEqual(ul.children[0].children[0].src, 'https://x/a.jpg');
  assert.strictEqual(ul.children[0].children[1].textContent, 'A · art museum');
  assert.strictEqual(ul.children[1].children[0].textContent, 'B'); }
for (const [ua, first] of [['iPhone', 'Apple Maps'], ['Android', 'Google Maps']]) {
  const ul = fake(); ul.parentNode = {};
  assert.strictEqual(m.render(ul, [s, { name: 'x' }], ua), 1);
  const li = ul.children[0];
  assert.strictEqual(li.children[0].textContent, s.name);       // textContent, never HTML
  assert.strictEqual(li.children[1].textContent, first);
  assert(li.children.slice(1).every(a => a.target === '_blank' && a.rel === 'noopener'));
  assert.strictEqual(ul.parentNode.hidden, false);
}
const ul = fake(); ul.parentNode = {}; m.render(ul, undefined, ''); assert.strictEqual(ul.parentNode.hidden, true);
// shape returned by get_trip_share_preview (jsonb numbers, ordered): all rows render, in order; a null-coord row is skipped
const rpc = JSON.parse('{"stops":[{"name":"Praça da Liberdade","lat":41.1463928,"lng":-8.6113376},{"name":"No coords","lat":null,"lng":null},{"name":"Ramen","lat":41.14596,"lng":-8.60983}]}');
const pl = fake(); pl.parentNode = {};
assert.strictEqual(m.render(pl, rpc.stops, 'Android'), 2);
assert.deepStrictEqual(pl.children.map(li => li.children[0].textContent), ['Praça da Liberdade', 'Ramen']);
assert(pl.children[0].children[1].href.endsWith('query=41.1463928,-8.6113376'));
for (const f of ['t/index.html', 'trip-card/index.html']) {
  const h = fs.readFileSync(f, 'utf8');
  assert(h.indexOf('stop-maps.js') > 0 && h.indexOf('id="stop-list"') > 0 && h.indexOf('id="stop-list"') < h.search(/play\.google\.com|id="lead"/), f);
}
// "Copy the list": inside the stops section (hidden with it), and share.js copies the page's text as is.
for (const f of ['t/index.html', 'es/t/index.html', 'pt/t/index.html']) assert(/<ul id="stop-list"><\/ul><button[^>]*id="copy-list" data-share data-page-type="trip-list" [\s\S]*'utm_source=share_sheet'\)\.join/.test(fs.readFileSync(f, 'utf8')), f);
let copied;
require('../static/share.js').share({ location: { href: 'https://nomadswipe.com/t/abc' }, document: {}, setTimeout() {}, navigator: { share: () => assert.fail('share sheet opened'), clipboard: { writeText: t => { copied = t; return Promise.resolve(); } } } },
  { nsText: 'Trip\nA: u', getAttribute: () => null, querySelector: () => ({}) });
assert.strictEqual(copied, 'Trip\nA: u');
console.log('stop-maps ok');
