// /add keeps the shared place: iPhone copies it, a computer's QR carries it. Run: node --test tests/add-place.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'add.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
};

function run(search, userAgent) {
  const el = (extra) => Object.assign({ textContent: '', hidden: true, style: {}, dataset: {}, on: {},
    classList: { add() {} }, closest() { return this; }, getAttribute: () => null,
    addEventListener(k, f) { this.on[k] = f; } }, extra);
  const names = [el(), el()], addrs = [el(), el()], places = [el()];
  const sends = ['wa', 'email'].map(m => el({ getAttribute: () => m }));
  const ids = { desk: el(), 'copy-place': el(), add: el() };
  const msg = el(), copied = [];
  const all = { '[data-name]': names, '[data-addr]': addrs, '[data-place]': places, '[data-send]': sends };
  const ctx = {
    URLSearchParams, location: { search },
    navigator: { userAgent, maxTouchPoints: 0, clipboard: { writeText: t => { copied.push(t); return Promise.resolve(); } } },
    document: { documentElement: { setAttribute() {} }, getElementById: id => ids[id], querySelector: () => msg, querySelectorAll: s => all[s] || [] },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  scripts.forEach(s => vm.runInContext(s, ctx));
  return { names, addrs, places, sends, ids, msg, copied };
}

test('iPhone shows the place and copies name and address as text', async () => {
  const p = run('?name=' + encodeURIComponent('<img src=x> Café') + '&addr=Rua%201', UA.iphone);
  assert.equal(p.names[0].textContent, '<img src=x> Café');
  assert.equal(p.addrs[0].textContent, 'Rua 1');
  assert.equal(p.places[0].hidden, false);
  p.ids['copy-place'].on.click();
  await null;
  assert.deepEqual(p.copied, ['<img src=x> Café, Rua 1']);
  assert.equal(p.msg.textContent, 'Copied.');
});

test('computer: the QR link and the mail body carry this place, for any phone', () => {
  const p = run('?name=Time%20Out&addr=Lisbon&from=x.com', UA.desktop);
  assert.equal(p.ids.desk.dataset.link, 'https://nomadswipe.com/add?name=Time%20Out&addr=Lisbon&from=x.com&s=qr');
  assert.match(decodeURIComponent(p.sends[1].href), /Open this on your phone: https:\/\/nomadswipe\.com\/add\?name=Time%20Out/);
  assert.doesNotMatch(html, /Android phone/);
  assert.match(html, /id="desk" hidden[\s\S]*qrcode-generator-2\.0\.4\.js[\s\S]*share-qr\.js/);
});

test('very long place text is capped, and the QR stays small enough to scan', () => {
  // 119 letters then an emoji: a cut inside a surrogate pair would make encodeURIComponent throw.
  const p = run('?name=' + 'a'.repeat(119) + encodeURIComponent('😀'.repeat(50)) + '&addr=' + encodeURIComponent('ж'.repeat(900)), UA.desktop);
  assert.equal(Array.from(p.names[0].textContent).length, 120);
  assert.equal(p.addrs[0].textContent.length, 200);
  assert.ok(p.ids.desk.dataset.link.length <= 510, p.ids.desk.dataset.link.length);
});

test('no place: no copy button, and the QR stays the /get one', () => {
  const p = run('', UA.desktop);
  assert.equal(p.places[0].hidden, true);
  assert.equal(p.ids.desk.style.display, 'none');
  assert.equal(p.names[0].textContent, '');
});
