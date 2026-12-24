// Bfb40fb: the article demo keeps the saved places. Run: NODE_PATH=<a checkout with jsdom>/node_modules node tests/demo-kept.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const tick = () => new Promise(r => setTimeout(r, 30));

async function demo(rename) {
  const dom = new JSDOM('<aside class="ns-ask"><div data-ns-demo><div class="ns-demo__stage"><figure class="ns-demo__card"></figure></div>' +
    '<div class="ns-demo__ctl" hidden><button data-dir="keep">Save</button></div><p class="ns-demo__msg"></p></div></aside>' +
    '<script data-slug="a-page"></script>', { runScripts: 'outside-only' });
  const w = dom.window;
  w.matchMedia = () => ({ matches: true }); // reduced motion: no attract mode, 1 ms swipes
  w.eval(read('static/ns/deck.js'));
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
