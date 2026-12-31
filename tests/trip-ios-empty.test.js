// iPhone visitors are told only what iOS 1.0.2 can do (B030384); an empty or over-100 trip says so (B757dae).
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', ANDROID = 'Mozilla/5.0 (Linux; Android 14) Mobile';
async function run(file, url, userAgent, preview, search = '') {
  const html = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]).find(x => x.includes("$('open').href"));
  const saved = {}, els = { saved };
  const el = id => els[id] || (els[id] = { style: {}, attrs: {}, cls: [], textContent: '', hidden: true, href: '', classList: { add(c) { els[id].cls.push(c); } },
    setAttribute(k, v) { this.attrs[k] = v; }, appendChild() {}, children: [], parentNode: { insertBefore(n, before) { saved.moved = before === els.share; } } });
  const window = { nsStopMaps: { render: (ul, stops) => stops.length, googleUrl: () => null } };
  vm.runInNewContext(src, { document: { getElementById: el, documentElement: el('root'), querySelectorAll: () => [], createElement: () => el('new') }, window, encodeURIComponent,
    localStorage: { setItem(k, v) { saved[k] = v; } }, navigator: { userAgent, maxTouchPoints: 5 }, location: { pathname: url, search, origin: 'https://nomadswipe.com' },
    fetch: async () => ({ ok: !!preview, json: async () => preview }) });
  await new Promise(setImmediate);
  return els;
}
const trip = (place_count, extra) => Object.assign({ trip_name: 'T', place_count, stops: Array(Math.min(place_count, 100)).fill({ name: 'a' }), destination_names: ['Lisbon'] }, extra);
for (const [d, back, cities, none] of [['', 'come back here', /picked cities but saved no places/, /No places are saved/], ['es/', 'vuelve aquí', /eligió ciudades/, /no tiene lugares guardados/], ['pt/', 'volte aqui', /escolheu cidades/, /não tem lugares salvos/]]) {
  test(d + 't/', async () => {
    const page = (ua, p) => run(d + 't/index.html', '/t/abcdefgh12', ua, p);
    const i = await page(IPHONE, trip(3));
    assert.ok(i.lead.textContent.includes(back));
    assert.deepEqual(i.lead.cls, ['ios-now']);
    assert.equal(i.note.style.display, 'none');
    assert.equal(i.lead.attrs['data-empty-trip'], undefined);
    assert.equal(i.capped, undefined);
    assert.equal(i.saved.moved, undefined);
    assert.equal((await page(IPHONE, trip(5))).saved.moved, true); // B833f30: the list past the 4th place goes below the store buttons
    const e = await page(ANDROID, trip(0));
    assert.match(e.lead.textContent, cities);
    assert.equal(e.lead.attrs['data-empty-trip'], '');
    assert.ok(!e.lead.textContent.includes(back));
    assert.ok((await page(IPHONE, trip(0))).lead.textContent.includes(back));
    assert.match((await page(ANDROID, trip(0, { destination_names: [] }))).lead.textContent, none);
    const big = await page(ANDROID, trip(140));
    assert.match(big.capped.textContent, /100 .*140/);
    assert.equal(big.capped.hidden, false);
    // Bd1d8b0: iPhone and computers can save a copy in the web diary; Android, empty trips and plan-together links cannot
    assert.equal(i.diary.hidden, false);
    assert.equal((await page('Mozilla/5.0 (Windows NT 10.0)', trip(3))).diary.hidden, false);
    assert.equal(big.diary.hidden, true);
    assert.equal((await page(IPHONE, trip(0))).diary.hidden, true);
    assert.equal((await run(d + 't/index.html', '/t/abcdefgh12', IPHONE, trip(3), '?join=1')).diary.hidden, true);
    assert.equal((await page(IPHONE + ' Instagram 300.0', trip(3))).diary.hidden, true); // sign-in cannot finish in an in-app browser
    assert.match(fs.readFileSync(path.join(__dirname, '..', d + 't/index.html'), 'utf8'), /\.btn\[hidden\]\{display:none\}/); // .btn sets display, which beats the hidden attribute
    i.diary.onclick({});
    assert.equal(i.saved['nomadswipe.pendingTripShare.v1'], 'abcdefgh12'); // the key the web diary bundle reads
    assert.ok(fs.readdirSync(path.join(__dirname, '../_expo/static/js/web')).some(f => fs.readFileSync(path.join(__dirname, '..', 'travel-diary.html'), 'utf8').includes(f) && fs.readFileSync(path.join(__dirname, '../_expo/static/js/web', f), 'utf8').includes('nomadswipe.pendingTripShare.v1')));
  });
  test(d + 'm/', async () => {
    const i = await run(d + 'm/index.html', '/m/abcdef0123', IPHONE, null);
    assert.match(i.lead.textContent, /iPhone/);
    assert.deepEqual(i.lead.cls, ['ios-now']);
    assert.equal(i.update.style.display, 'none');
    assert.equal((await run(d + 'm/index.html', '/m/abcdef0123', ANDROID, null)).lead, undefined);
  });
}
