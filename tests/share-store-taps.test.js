// /t/ and /m/ store badges: iPhone goes through the counted /go/ios link, Android keeps the token referrer and counts the tap without it [Ba535b5].
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';

function run(file, url, ua, extra = {}) {
  const els = {};
  const el = () => ({ style: {}, classList: { add() {} }, on: {}, addEventListener(n, f) { this.on[n] = f; }, querySelector: () => ({}), appendChild() {} });
  const get = id => (els[id] = els[id] || el());
  get('desk').style.display = '';
  get('ios').href = /id="ios" href="([^"]+)"/.exec(read(file))[1];
  const sent = [];
  const ctx = {
    document: { getElementById: get, querySelectorAll: () => [], documentElement: el(), createElement: el },
    navigator: { userAgent: ua, maxTouchPoints: 5, ...extra }, location: new URL('https://nomadswipe.com' + url),
    fetch: (u, o) => { sent.push({ u, o }); return new Promise(() => {}); },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const page = [...read(file).matchAll(/<script>\s*(\(function \(\) \{[\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes("$('play')"));
  vm.runInContext(page, ctx);
  vm.runInContext(read('static/ns/share-qr.js'), ctx);
  const tap = id => { sent.length = 0; get(id).on.click?.(); return sent.map(s => s.o.body); };
  return { play: get('play').href, ios: get('ios').href, tap };
}

for (const [file, url, kind, token] of [
  ['t/index.html', '/t/SECRETtoken1?join=1', 'trip', 'nsshare=SECRETtoken1&join=1&utm_source=nomadswipe&utm_medium=trip'],
  ['es/t/index.html', '/t/SECRETtoken1', 'trip', 'nsshare=SECRETtoken1&utm_source=nomadswipe&utm_medium=trip'],
  ['pt/t/index.html', '/t/SECRETtoken1', 'trip', 'nsshare=SECRETtoken1&utm_source=nomadswipe&utm_medium=trip'],
  ['m/index.html', '/m/abcdef0123', 'match', 'nsmatch=abcdef0123&utm_source=nomadswipe&utm_medium=match'],
  ['es/m/index.html', '/m/abcdef0123', 'match', 'nsmatch=abcdef0123&utm_source=nomadswipe&utm_medium=match'],
  ['pt/m/index.html', '/m/abcdef0123', 'match', 'nsmatch=abcdef0123&utm_source=nomadswipe&utm_medium=match'],
]) {
  test(file + ' store taps are counted and keep the token', () => {
    assert.equal(run(file, url, IPHONE).ios, `/go/ios/${kind}/share`);
    for (const ua of [ANDROID, ANDROID + ' Instagram 300.0', ANDROID.replace('Pixel 8', 'Pixel 8; wv)')]) {
      const a = run(file, url, ua);
      assert.equal(a.ios, a.play);
      assert.equal(a.play.startsWith('intent://'), ua !== ANDROID);
      assert.equal(new URLSearchParams(a.play.split('#')[0].split('?')[1]).get('referrer'), token);
      for (const id of ['play', 'ios']) assert.deepEqual(a.tap(id), [`{"p_slug":"share","p_what":"${kind}","p_device":"android"}`]);
    }
    assert.deepEqual(run(file, url, ANDROID, { globalPrivacyControl: true }).tap('play'), []);
  });
}
