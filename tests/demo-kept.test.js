// Bfb40fb: the article demo keeps the saved places. Run: NODE_PATH=<a checkout with jsdom>/node_modules node tests/demo-kept.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const tick = () => new Promise(r => setTimeout(r, 30));

async function demo(rename, trip = true) {
  const dom = new JSDOM('<aside class="ns-ask"><div data-ns-demo><div class="ns-demo__stage"><figure class="ns-demo__card"></figure></div>' +
    '<div class="ns-demo__ctl" hidden><button data-dir="keep">Save</button></div><p class="ns-demo__msg"></p></div></aside>' +
    '<script data-slug="a-page"></script>', { runScripts: 'outside-only' });
  const w = dom.window;
  w.matchMedia = () => ({ matches: true }); // reduced motion: no attract mode, 1 ms swipes
  w.eval(read('static/ns/deck.js'));
  if (trip) w.eval(read('static/ns/demo-trip.js'));
  let js = read('static/ns/cta-demo.js');
  if (rename) js = js.replace('"Oceanário de Lisboa"', JSON.stringify(rename));
  w.eval(js);
  const save = async () => { w.document.querySelector('[data-dir=keep]').click(); await tick(); };
  return { w, save, kept: () => w.document.querySelector('.ns-demo__kept') };
}
const go = 'https://nomadswipe.com/go/app/keep/a-page';

test('1 save shows nothing', async () => {
  const d = await demo();
  await d.save();
  assert.strictEqual(d.kept(), null);
});

test('2 saves show both names, map links and encoded share links', async () => {
  const d = await demo();
  await d.save(); await d.save();
  const [a, b, wa, mail] = d.kept().querySelectorAll('a');
  assert.deepStrictEqual([a.textContent, b.textContent], ['Oceanário de Lisboa, Lisbon', 'The High Line, New York']);
  assert.strictEqual(a.getAttribute('href'), 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Oceanário de Lisboa Lisbon'));
  const text = decodeURIComponent(wa.getAttribute('href').split('https://wa.me/?text=')[1]);
  assert.strictEqual(text, `My saved places:\n\nOceanário de Lisboa, Lisbon\n${a.getAttribute('href')}\n\nThe High Line, New York\n${b.getAttribute('href')}\n\nNomadSwipe: ${go}`);
  assert.strictEqual(mail.getAttribute('href'), 'mailto:?subject=My%20saved%20places&body=' + encodeURIComponent(text));
});

test('a name with & and quotes stays text and stays inside its parameter', async () => {
  const name = `Tom & "Jerry's" <b>#1</b>`;
  const d = await demo(name);
  await d.save(); await d.save();
  const [a, , wa, mail] = d.kept().querySelectorAll('a');
  assert.strictEqual(a.textContent, name + ', Lisbon');
  assert.strictEqual(d.kept().querySelector('b'), null);
  assert.strictEqual(new URL(a.href).searchParams.get('query'), name + ' Lisbon');
  for (const [u, k] of [[wa.href, 'text'], [mail.href, 'body']]) assert.ok(new URL(u).searchParams.get(k).endsWith(go) && new URL(u).searchParams.get(k).includes(name), k);
});

// Bcdc06b: "Open these on my phone" (static/ns/demo-trip.js)
const TOKEN = 'abcDEF12_-34';
function answer(w, ok = true, body = TOKEN) {
  const calls = [], gone = [];
  w.fetch = async (url, o) => { calls.push({ url, o }); return { ok, status: ok ? 200 : 500, json: async () => body }; };
  w.NSDemoTrip.go = u => gone.push(u);
  return { calls, gone };
}
const phone = w => Object.defineProperty(w.navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 14) Mobile', configurable: true });
async function two(rename) {
  const d = await demo(rename);
  await d.save(); await d.save();
  return { d, btn: d.kept().querySelector('button.ns-phone') };
}

test('nothing is sent before the tap; a phone gets the slugs minted and goes to /t/', async () => {
  const { d, btn } = await two();
  phone(d.w);
  const net = answer(d.w);
  assert.strictEqual(btn.textContent, 'Open these on my phone');
  assert.strictEqual(net.calls.length, 0);
  btn.click(); await tick();
  assert.strictEqual(net.calls.length, 1);
  assert.ok(net.calls[0].url.endsWith('/rest/v1/rpc/demo_trip_link'));
  assert.deepStrictEqual(JSON.parse(net.calls[0].o.body), { p_slugs: ['oceanario', 'high-line'] });
  assert.deepStrictEqual(net.gone, ['/t/' + TOKEN]);
});

test('a computer gets the QR code and the link instead of the send row', async () => {
  const { d, btn } = await two();
  d.w.eval(read('static/vendor/qrcode-generator-2.0.4.js') + ';window.qrcode = qrcode;');
  const net = answer(d.w);
  btn.click(); await tick();
  assert.deepStrictEqual(net.gone, []);
  const fig = d.kept().querySelector('figure');
  assert.ok(fig.querySelector('img').src.startsWith('data:image/'));
  assert.strictEqual(fig.querySelector('a').getAttribute('href'), '/t/' + TOKEN);
  assert.strictEqual(d.kept().querySelector('a[href^="https://wa.me/"]'), null);
});

for (const [name, ok, body] of [['an error answer', false, {}], ['a bad token', true, '"><x>']]) test(name + ': one line says so, WhatsApp and Email stay, the button works again', async () => {
  const { d, btn } = await two();
  const net = answer(d.w, ok, body);
  btn.click(); await tick(); btn.click(); await tick();
  assert.strictEqual(net.calls.length, 2);
  assert.deepStrictEqual(net.gone, []);
  assert.strictEqual(btn.disabled, false);
  assert.strictEqual(d.kept().querySelectorAll('[role=status]').length, 1);
  assert.strictEqual(d.kept().querySelector('[role=status]').textContent, 'That did not work. Use WhatsApp or Email.');
  assert.ok(d.kept().querySelector('a[href^="https://wa.me/"]') && d.kept().querySelector('a[href^="mailto:"]'));
});

test('the article demo loads the helper only once places are kept, then shows the button', async () => {
  const d = await demo(undefined, false);
  const script = () => d.w.document.querySelector('script[src="/static/ns/demo-trip.js"]');
  await d.save();
  assert.strictEqual(script(), null);
  await d.save();
  assert.strictEqual(d.kept().querySelector('button'), null);
  d.w.eval(read('static/ns/demo-trip.js'));
  script().dispatchEvent(new d.w.Event('load'));
  assert.strictEqual(d.kept().querySelectorAll('button.ns-phone').length, 1);
});

test('home end card: the button joins WhatsApp and Email and sends the saved slugs', async () => {
  const src = read('index.html').match(/var own = \[\];[\s\S]*?(?=\n\s*function onEnd\()/)[0];
  const w = new JSDOM('<article class="card end"><p>Plan your own city in the app</p></article>', { runScripts: 'outside-only' }).window;
  w.eval(read('static/ns/demo-trip.js'));
  w.eval(`${src}; own = [{ slug: 'malba', title: 'MALBA', city: 'Buenos Aires' }]; keepList(document.querySelector('.end'));`);
  phone(w);
  const net = answer(w);
  assert.strictEqual(w.document.querySelectorAll('.keep a').length, 2);
  w.document.querySelector('.keep button').click(); await tick();
  assert.deepStrictEqual(JSON.parse(net.calls[0].o.body), { p_slugs: ['malba'] });
  assert.deepStrictEqual(net.gone, ['/t/' + TOKEN]);
});

// The server refuses a slug it does not know, so both demos' places must be on the allow list of demo_trip_link.
test('every demo place is one of the eight the function accepts', () => {
  const allowed = ['oceanario', 'high-line', 'british-museum', 'botanic-garden-sydney', 'malba', 'pier-39', 'acropolis-museum', 'livraria-lello'].sort();
  assert.deepStrictEqual(JSON.parse(read('static/ns/home/places.json')).map(p => p.slug).sort(), allowed);
  for (const [, s] of read('static/ns/cta-demo.js').matchAll(/^\s*\["([a-z0-9-]+)",/gm)) assert.ok(allowed.includes(s), s);
});
