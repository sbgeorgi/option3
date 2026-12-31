// The computer QR of a shared trip carries src=t-desk-qr; a phone that opens it counts one 'deskqr' [Bdd2fcd].
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '..', 'static/ns/share-qr.js'), 'utf8');
const WIN = 'Mozilla/5.0 (Windows NT 10.0) Chrome/120';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1';

function run(href, ua, nav = {}) {
  const sent = [];
  let encoded = null, url = new URL(href);
  const img = { setAttribute() {} };
  const box = { style: {}, dataset: {}, querySelector: () => img };
  const location = { get href() { return url.href; }, get pathname() { return url.pathname; }, get search() { return url.search; } };
  vm.runInNewContext(code, {
    navigator: { userAgent: ua, ...nav }, location, URL,
    history: { replaceState: (a, b, u) => { url = new URL(u); } },
    document: { getElementById: id => (id === 'desk' ? box : null), querySelectorAll: () => [] },
    qrcode: () => ({ addData: d => { encoded = d; }, make() {}, createDataURL: () => 'data:' }),
    fetch: (u, o) => { sent.push(JSON.parse(o.body)); return Promise.resolve(); },
  });
  return { sent, encoded, href: url.href };
}

const TRIP = 'https://nomadswipe.com/t/abcdefgh12?join=1';

test('computer: the QR carries the mark, nothing is counted', () => {
  const r = run(TRIP, WIN);
  assert.equal(r.encoded, TRIP + '&src=t-desk-qr');
  assert.deepEqual(r.sent, []);
});

test('phone: one count, and the mark leaves the address', () => {
  const r = run(TRIP + '&src=t-desk-qr', IPHONE);
  assert.deepEqual(r.sent, [{ p_slug: 'share', p_what: 'deskqr', p_device: 'ios' }]);
  assert.equal(r.href, TRIP);
});

test('no count without the mark, under GPC, or on a match page', () => {
  assert.deepEqual(run(TRIP, IPHONE).sent, []);
  assert.deepEqual(run(TRIP + '&src=t-desk-qr', IPHONE, { globalPrivacyControl: true }).sent, []);
  const match = 'https://nomadswipe.com/m/abcdefgh12';
  assert.equal(run(match, WIN).encoded, match);
  assert.deepEqual(run(match + '?src=t-desk-qr', IPHONE).sent, []);
});
