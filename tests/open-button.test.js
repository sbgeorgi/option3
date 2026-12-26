// The shared trip and match pages: "Open" is hidden on computers, an intent link with a Play fallback on Android, the app scheme on iPhone.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const UA = {
  desktop: ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130', 0],
  android: ['Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130 Mobile', 5],
  iphone: ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5],
  ipad: ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5],
};
function run(file, url, [userAgent, maxTouchPoints]) {
  const html = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]).find(x => x.includes("$('open').href"));
  const els = {};
  const el = id => els[id] || (els[id] = { style: {}, dataset: {}, classList: { add() {} }, hidden: true, addEventListener() {}, appendChild() {},
    href: id === 'play' ? html.match(/id="play"[^>]*href="([^"]+)"/)[1].replace(/&amp;/g, '&') : '' });
  const navigator = { userAgent, maxTouchPoints, language: 'en' };
  const never = { then() { return never; }, catch() { return never; } };
  const document = { getElementById: el, documentElement: el('root'), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: () => el('new') };
  vm.runInNewContext(src, { document, navigator, location: { pathname: url.split('?')[0], search: url.slice(url.split('?')[0].length), href: 'https://nomadswipe.com' + url }, fetch: () => never, window: {}, encodeURIComponent, URLSearchParams });
  return els;
}
for (const [file, url, target] of [['t/index.html', '/t/abcdefgh12', 't/abcdefgh12'], ['pt/t/index.html', '/t/abcdefgh12', 't/abcdefgh12'], ['es/t/index.html', '/t/abcdefgh12', 't/abcdefgh12'], ['m/index.html', '/m/ABCDEF0123', 'm/abcdef0123'], ['pt/m/index.html', '/m/ABCDEF0123', 'm/abcdef0123'], ['es/m/index.html', '/m/ABCDEF0123', 'm/abcdef0123']]) {
  test(file, () => {
    assert.equal(run(file, url, UA.desktop).open.style.display, 'none');
    const a = run(file, url, UA.android);
    assert.notEqual(a.open.style.display, 'none');
    assert.ok(a.open.href.startsWith('intent://' + target + '#Intent;scheme=nomadswipe;package=com.gchertkov.SwipeNomad;'), a.open.href);
    assert.equal(decodeURIComponent(a.open.href.match(/browser_fallback_url=([^;]+);end$/)[1]), a.play.href);
    for (const k of ['iphone', 'ipad']) {
      const i = run(file, url, UA[k]);
      assert.equal(i.open.style.display === 'none', url.startsWith('/m/'), 'iOS 1.0.2 opens trips, not matches');
      assert.equal(i.open.href, 'nomadswipe://' + target);
    }
  });
}
test('share QR encodes the exact link, on computers only', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'static/ns/share-qr.js'), 'utf8');
  const href = 'https://nomadswipe.com/t/abcdefgh12?hl=pt';
  for (const [k, [userAgent, maxTouchPoints]] of Object.entries(UA)) {
    let data; const img = { setAttribute(k) { img[k] = true; } }, box = { hidden: true, style: {}, querySelector: () => img };
    const badges = [{ style: {} }, { style: {} }];
    const qrcode = () => ({ addData(d) { data = d; }, make() {}, createDataURL: () => 'data:qr' });
    vm.runInNewContext(src, { document: { getElementById: id => id === 'copy-list' ? null : box, querySelectorAll: () => badges }, navigator: { userAgent, maxTouchPoints }, location: { href }, qrcode });
    assert.equal(box.hidden, k !== 'desktop', k);
    assert.equal(data, k === 'desktop' ? href : undefined, k);
    assert.equal(!!img['data-link-qr'], k === 'desktop', k);
    assert.deepEqual(badges.map(b => b.style.display), Array(2).fill(k === 'desktop' ? 'none' : undefined), k);
  }
  for (const f of ['m', 't', 'pt/t', 'es/t']) assert.match(fs.readFileSync(path.join(__dirname, '..', f, 'index.html'), 'utf8'), /id="desk" hidden[\s\S]*qrcode-generator-2\.0\.4\.js[\s\S]*share-qr\.js/);
});
// No released app reads nsmatch yet (app commit 25087340), so no page may promise that the match opens by itself.
test('/m/ asks every friend to open the link again after installing', () => {
  for (const [f, again] of [['m/index.html', 'open this link again'], ['pt/m/index.html', 'abra este link de novo'], ['es/m/index.html', 'vuelve a abrir este enlace']]) {
    assert.ok(fs.readFileSync(path.join(__dirname, '..', f), 'utf8').match(/id="lead">([^<]*)</)[1].includes(again), f);
    assert.equal((run(f, '/m/ABCDEF0123', UA.android).lead || {}).textContent, undefined, f);
  }
});
test('m/index.html Play link carries the match code through the install', () => {
  const ref = new URL(run('m/index.html', '/m/ABCDEF0123', UA.android).play.href).searchParams.get('referrer');
  assert.equal(ref.match(/(?:^|[?&#\s])nsmatch=([0-9a-f]{10})(?=[&#]|$)/i)?.[1], 'abcdef0123'); // the app's own pattern (lib/matchSession.ts)
});
for (const [f, url, extraRef] of [['t/index.html', '/t/abcdefgh12', 'nsshare=abcdefgh12&utm_source=nomadswipe&utm_medium=trip'], ['pt/t/index.html', '/t/abcdefgh12', 'nsshare=abcdefgh12&utm_source=nomadswipe&utm_medium=trip'], ['es/t/index.html', '/t/abcdefgh12', 'nsshare=abcdefgh12&utm_source=nomadswipe&utm_medium=trip'],
  ['m/index.html', '/m/ABCDEF0123', 'nsmatch=abcdef0123&utm_source=nomadswipe&utm_medium=match']]) {
  test(f + ' Play button keeps the trip or match and opens the Play app from in-app browsers', () => {
    const ref = 'referrer=' + encodeURIComponent(extraRef);
    const plain = run(f, url, UA.android).play.href;
    assert.equal(plain, 'https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&' + ref);
    for (const extra of ['; wv) Chrome/130', ' Instagram 300.0', ' [FBAN/Orca-Android;FBAV/400]']) {
      const h = run(f, url, [UA.android[0] + extra, 5]).play.href;
      assert.ok(h.startsWith('intent://details?id=com.gchertkov.SwipeNomad&' + ref + '#Intent;scheme=market;package=com.android.vending;'), h);
    }
    assert.ok(run(f, url, [UA.iphone[0] + ' Instagram 300.0', 5]).play.href.startsWith('https://'));
  });
  if (f.startsWith('m/')) continue; // the two checks below are about trip links only
  test(f + ' brings the store badges back when the trip is gone', () => {
    assert.match(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /function notFound\(\) \{[\s\S]{0,800}'\.pair, \.ns-ask__get'\), function \(el\) \{ el\.style\.display = ''/);
  });
  test(f + ' has one Play button, the one that carries the trip', () => {
    assert.equal(fs.readFileSync(path.join(__dirname, '..', f), 'utf8').match(/<a [^>]*href="[^"]*(?:\/go\/play|play\.google\.com)/g).length, 1);
  });
  test(f + ' without a trip promises none', () => {
    const e = run(f, '/t/x', UA.android);
    for (const id of ['open', 'note', 'share']) assert.equal(e[id].style.display, 'none');
    assert.ok(e.lead.textContent && !/waiting|estará|espera/.test(e.lead.textContent));
  });
}
for (const [f, lead] of [['t/index.html', /join this trip and plan it together/], ['es/t/index.html', /Te unes a este viaje/], ['pt/t/index.html', /entra nesta viagem/]]) {
  test(f + ' passes join=1 of a plan-together link to the app and through the install', () => {
    for (const q of ['?join=1', '?fbclid=x&join=1']) {
      const a = run(f, '/t/abcdefgh12' + q, UA.android);
      assert.ok(a.open.href.startsWith('intent://t/abcdefgh12?join=1#Intent;scheme=nomadswipe;'), a.open.href);
      assert.equal(new URL(a.play.href).searchParams.get('referrer'), 'nsshare=abcdefgh12&join=1&utm_source=nomadswipe&utm_medium=trip');
      assert.equal(run(f, '/t/abcdefgh12' + q, UA.iphone).open.href, 'nomadswipe://t/abcdefgh12?join=1');
      assert.match(a.lead.textContent, lead);
    }
  });
  test(f + ' without join=1 stays a copy link', () => {
    for (const q of ['', '?join=10', '?rejoin=1']) {
      const a = run(f, '/t/abcdefgh12' + q, UA.android);
      assert.ok(a.open.href.startsWith('intent://t/abcdefgh12#Intent;'), a.open.href);
      assert.equal(new URL(a.play.href).searchParams.get('referrer'), 'nsshare=abcdefgh12&utm_source=nomadswipe&utm_medium=trip');
      assert.equal(run(f, '/t/abcdefgh12' + q, UA.iphone).open.href, 'nomadswipe://t/abcdefgh12');
      assert.equal(a.lead?.textContent, undefined); // the page's own lead stays
    }
  });
}
test('a broken link keeps its store badges', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'static/ns/share-qr.js'), 'utf8');
  vm.runInNewContext(src, { document: { getElementById: id => id === 'copy-list' ? null : { style: { display: 'none' } } }, navigator: { userAgent: UA.desktop[0], maxTouchPoints: 0 } });
});
test('iPhone in Facebook, Messenger or Instagram gets the Open in Safari note on /m/ and /t/', () => {
  for (const [f, url] of [['m/index.html', '/m/ABCDEF0123'], ['m/index.html', '/m/bad'], ['t/index.html', '/t/abcdefgh12'], ['pt/t/index.html', '/t/abcdefgh12'], ['es/t/index.html', '/t/abcdefgh12']]) {
    assert.match(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /id="inapp" hidden>[^<]*Safari/);
    for (const app of [' [FBAN/MessengerForiOS;FBAV/400]', ' [FBAN/FBIOS]', ' Instagram 300.0'])
      assert.equal(run(f, url, [UA.iphone[0] + app, 5]).inapp.hidden, false, f + app);
    for (const ua of [UA.iphone, UA.desktop, [UA.android[0] + ' Instagram 300.0', 5]])
      assert.equal(run(f, url, ua).inapp.hidden, true, f + ua[0]);
  }
});
test('/m/* has the hl= and Language= rules of /t/*, plain rule last; pt and es pages build the same Play referrer', () => {
  const rules = fs.readFileSync(path.join(__dirname, '..', '_redirects'), 'utf8').split(/\r?\n/).filter(l => /^\/[tm]\/\*/.test(l)).map(l => l.split(/\s+/).join(' '));
  const of = p => rules.filter(l => l.startsWith('/' + p + '/*') && !l.includes('join=') && !l.includes('embed=')).map(l => l.replaceAll('/' + p + '/', '/x/'));
  assert.deepEqual(of('m'), of('t'));
  assert.equal(of('m').at(-1), '/x/* /x/index.html 200');
  const play = f => run(f, '/m/ABCDEF0123', UA.android).play.href;
  for (const l of ['pt', 'es']) {
    assert.equal(play(l + '/m/index.html'), play('m/index.html'));
  }
});
