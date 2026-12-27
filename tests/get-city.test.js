// /get keeps the city it came from (B69bc41): nsdest in the Play link, the city in the computer heading.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const NSDest = require('../static/ns/dest.js');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const scripts = html => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36';

function get(file, search, ua = PC) {
  const window = {}, location = { search };
  const document = { documentElement: { setAttribute() {} }, createElement: () => ({}), head: { appendChild() {} } };
  new Function('window', 'location', 'navigator', 'document', 'NSGet', scripts(read(file)).find(s => s.includes('window.NSGet=')).replace(/\bNSGet\.go/g, 'window.NSGet.go'))(window, location, { userAgent: ua, maxTouchPoints: 0 }, document);
  return window.NSGet;
}
const nsdest = play => new URLSearchParams(new URL(play).searchParams.get('referrer')).get('nsdest');

test('the Play link carries the city of ?d= or of a city page slug', () => {
  for (const [search, city] of [['?s=lisbon-2-day-itinerary', 'lisbon'], ['?s=5-days-in-mexico-city-itinerary', 'mexico-city'], ['?s=nyc-3-day-itinerary', 'new-york-city'],
    ['?s=blog&d=porto', 'porto'], ['?s=lisbon-2-day-itinerary&d=porto', 'porto'], ['?s=blog', null], ['', null], ['?d=a%26b', null], ['?d=' + 'a'.repeat(65), null]]) {
    assert.equal(nsdest(get('get.html', search).play), city, search);
  }
  assert.equal(get('id/get.html', '?d=bali').play, '/go/play/get/id?d=bali');
  assert.equal(get('id/get.html', '?d=a%26b').play, '/go/play/get/id');
});

test('the same slugs name the same city in go.js', () => {
  const pattern = src => /\/\^\(\?:\(\[a-z0-9\]\+.*?\$\//.exec(src)[0];
  for (const f of ['get.html', 'es/get.html', 'pt/get.html']) assert.equal(pattern(read(f)), pattern(read('netlify/edge-functions/go.js')), f);
});

test('the computer heading names a known city only', () => {
  const foot = scripts(read('get.html')).find(s => s.includes('nsPhoneLink'));
  const heading = city => {
    let ready;
    const h1 = { firstChild: { data: 'Get NomadSwipe' } };
    const document = { addEventListener: (n, f) => { ready = f; }, querySelector: q => (q === '#computer h1' ? h1 : null), querySelectorAll: () => [], getElementById: () => ({ addEventListener() {} }) };
    new Function('window', 'document', 'location', 'NSDest', foot)({ NSGet: { city, play: '' }, NSDest }, document, { search: '' }, NSDest);
    ready();
    return h1.firstChild.data;
  };
  assert.equal(heading('lisbon'), 'Plan Lisbon');
  assert.equal(heading('rio-de-janeiro'), 'Plan Rio de Janeiro');
  assert.equal(heading('sao-paulo'), 'Plan S\u00e3o Paulo');
  for (const c of ['', 'to-visit-lisbon', 'atlantis']) assert.equal(heading(c), 'Get NomadSwipe', c);
});

test('the browser diary link carries a known city and keeps its utm tags (B2c11a7)', () => {
  const html = read('get.html'), foot = scripts(html).find(s => s.includes('nsPhoneLink'));
  const before = html.match(/href="(\/travel-diary\?utm_[^"]+)"/)[1].replace(/&amp;/g, '&');
  const diary = city => {
    let ready;
    const a = { href: before, getAttribute: () => before };
    const document = { addEventListener: (n, f) => { ready = f; }, querySelector: q => (q === '#computer a[href^="/travel-diary?"]' ? a : q === '#computer h1' ? { firstChild: {} } : null), querySelectorAll: () => [], getElementById: () => ({ addEventListener() {} }) };
    new Function('window', 'document', 'location', 'NSDest', foot)({ NSGet: { city, play: '' }, NSDest }, document, { search: '' }, NSDest);
    ready();
    return a.href;
  };
  assert.equal(diary('rio-de-janeiro'), before.replace('?', '?city=rio-de-janeiro&'));
  assert.equal(diary('bali'), before.replace('?', '?city=denpasar&'));
  for (const c of ['', 'atlantis']) assert.equal(diary(c), before, c);
});

test('the web deck links carry a known city on /get, es and pt (B561fa1)', () => {
  for (const file of ['get.html', 'es/get.html', 'pt/get.html']) {
    const html = read(file), foot = scripts(html).find(s => s.includes('nsPhoneLink'));
    const hrefs = [...html.matchAll(/href="(\/discover\?[^"]+)"/g)].map(m => m[1].replace(/&amp;/g, '&'));
    assert.equal(hrefs.length, 2, file);
    assert.match(html, /<script src="\/static\/ns\/dest\.js" defer>/, file);
    const deck = search => {
      let ready;
      const links = hrefs.map(h => ({ href: h, getAttribute: () => h }));
      const document = { addEventListener: (n, f) => { ready = f; }, querySelector: q => (q === '[data-handoff]' ? { addEventListener() {} } : null), querySelectorAll: q => (q === 'a[href^="/discover?"]' ? links : []), getElementById: () => ({ addEventListener() {} }) };
      new Function('window', 'document', 'location', 'NSDest', foot)({ NSGet: get(file, search), NSDest }, document, { search: '' }, NSDest);
      ready();
      return links.map(a => a.href);
    };
    const lisbon = hrefs.map(h => h.replace('?', '?city=lisbon&'));
    assert.deepEqual(deck('?s=lisbon-2-day-itinerary'), lisbon, file);
    assert.deepEqual(deck('?s=blog&d=lisbon'), lisbon, file);
    for (const search of ['', '?s=blog', '?d=atlantis']) assert.deepEqual(deck(search), hrefs, file + search);
  }
});
