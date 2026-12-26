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

// B04139e: every listing request form takes optional opening hours and a photo; approval needs both.
for (const page of ['for-cafes.html', 'for-coworking.html', 'for-hostels.html', 'for-tourism-offices.html', 'es/add-place.html', 'pt/add-place.html']) {
  test(page + ': the request form takes optional hours and a photo with permission', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    const [form] = src.match(/<form[^>]*name="add-place-photo"[\s\S]*?<\/form>/);
    assert.match(form, /^<form[^>]*enctype="multipart\/form-data"/);
    const field = (n) => (form.match(new RegExp('<input[^>]*name="' + n + '"[^>]*>')) || [''])[0];
    assert.match(field('hours'), /maxlength="160"/);
    assert.match(field('photo'), /type="file" accept="image\/jpeg,image\/png,image\/webp"/);
    assert.match(field('photo_ok'), /type="checkbox" value="yes"/);
    for (const n of ['hours', 'photo', 'photo_ok', 'email']) assert.doesNotMatch(field(n), /\srequired\b/);
    assert.match(form, /7 MB/);
    const ids = [...src.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);

    // The page script: choosing a photo makes the permission tick required, and an oversized file blocks the send.
    const script = [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('photo_ok'));
    let change, error = '';
    const photo = { files: [], dataset: { big: 'too big' }, addEventListener(k, f) { change = f; }, setCustomValidity(m) { error = m; } };
    const ok = { required: false };
    vm.runInNewContext(script, { document: { querySelector: () => ({ elements: { photo, photo_ok: ok } }) } });
    for (const [files, required, message] of [[[{ size: 1000 }], true, ''], [[{ size: 7340033 }], true, 'too big'], [[], false, '']]) {
      photo.files = files; change();
      assert.equal(ok.required, required);
      assert.equal(error, message);
    }
  });
}
// Netlify records only the fields in the one definition it keeps per form name, so same name must mean same fields.
test('every form with the same request name has the same fields', () => {
  const root = path.join(__dirname, '..'), seen = {};
  for (const dir of ['', 'es', 'pt', 'alternatives']) {
    for (const f of fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.html'))) {
      const src = fs.readFileSync(path.join(root, dir, f), 'utf8');
      for (const [form, name] of src.matchAll(/<form[^>]*\sname="(add-place[^"]*)"[\s\S]*?<\/form>/g)) {
        assert.ok(form.includes('name="form-name" value="' + name + '"'), f);
        const fields = [...new Set([...form.matchAll(/<(?:input|select|textarea)[^>]*\sname="([^"]+)"/g)].map(m => m[1]))].sort().join(' ');
        (seen[name] ||= {})[fields] ||= dir + '/' + f;
      }
    }
  }
  assert.deepEqual(Object.keys(seen).sort(), ['add-place', 'add-place-list', 'add-place-photo']);
  for (const name in seen) assert.equal(Object.keys(seen[name]).length, 1, name + ': ' + JSON.stringify(seen[name]));
});
