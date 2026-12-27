// Localized /get pages (the English one is covered in netlify/tests/go.test.mjs): ?s= and ?d= survive into the computer's QR and send links, and ?d= into the phone's Play auto-open [Bfd525a].
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36';

function run(file, search, ua) {
  const html = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const scripts = [...html.matchAll(/<script>\s*(\(function\(\)\{[\s\S]*?)<\/script>/g)].map(m => m[1]);
  const open = scripts.find(s => s.includes('window.NSGet=')), foot = scripts.find(s => s.includes('get_open'));
  const mails = [...html.matchAll(/<a\b[^>]*data-handoff[^>]*?href="([^"]+)"/g)].map(m => {
    const a = { href: m[1], getAttribute: n => (n === 'href' ? m[1] : 'email'), addEventListener() {} };
    return a;
  });
  const imgs = [{}, {}], ready = [], went = [];
  const document = {
    documentElement: { setAttribute() {} },
    getElementById: () => ({ addEventListener() {}, getAttribute: () => '', setAttribute() {} }),
    addEventListener: (n, f) => n === 'DOMContentLoaded' && ready.push(f),
    querySelector: s => (s === '#computer .tile img' ? imgs[0] : mails[0]),
    querySelectorAll: s => (s.includes('data-handoff') ? mails : s.includes('img') ? imgs : []),
  };
  const qrcode = () => { let d; return { addData: x => (d = x), make() {}, createDataURL: () => 'qr:' + d }; };
  const ctx = { document, qrcode, navigator: { userAgent: ua, maxTouchPoints: 0 }, location: { search, hostname: 'nomadswipe.com', replace: u => went.push(u) } };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(open, ctx);
  vm.runInContext(/<script>(if\(NSGet\.go\)[^<]*)<\/script>/.exec(html)[1], ctx); // the head's redirect line
  vm.runInContext(foot, ctx);
  ready.forEach(f => f());
  return { mails, imgs, went };
}

for (const file of ['es/get.html', 'pt/get.html', 'de/get.html', 'fr/get.html', 'it/get.html', 'id/get.html']) {
  test(file + ' keeps page and city', () => {
    const link = 'https://nomadswipe.com/go/app/qr/blog?d=lisbon';
    const pc = run(file, '?s=blog&d=lisbon', PC);
    assert.equal(pc.imgs[0].src, 'qr:' + link);
    const long = 'places-travel-vs-atlas-obscura-for-travel-planning'; // over 40 characters, a real page
    assert.equal(run(file, '?s=' + long, PC).imgs[0].src, 'qr:https://nomadswipe.com/go/app/qr/' + long);
    assert.ok(pc.mails.length);
    for (const a of pc.mails) assert.ok(a.href.includes(encodeURIComponent(link)), a.href);
    const plain = run(file, '', PC);
    assert.equal(plain.imgs[0].src, undefined);
    for (const a of plain.mails) assert.ok(a.href.includes('qr%2Fget'));
    const l = file.slice(0, 2);
    assert.deepEqual(run(file, '?s=blog&d=lisbon', ANDROID).went, [`/go/play/get/${l}?d=lisbon`]);
    assert.deepEqual(run(file, '?d=a%26b', ANDROID).went, [`/go/play/get/${l}`]);
  });
}

test('every /get links the install-from-this-computer line, and the demo block stays out of the QR column [B9a94bb]', () => {
  for (const file of ['get.html', ...['de', 'es', 'fr', 'id', 'it', 'pt'].map(l => l + '/get.html')]) {
    const html = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    const desk = html.slice(html.indexOf('id="computer"'), html.indexOf('</section>', html.indexOf('id="computer"')));
    assert.equal(desk.split('<a href="/go/play/pc/get"').length, 2, file);
    assert.ok(html.includes('"/go/play/pc/")'), file + ' drops city and source');
    const demo = desk.indexOf('ns-ask');
    assert.ok(demo < 0 || demo > desk.indexOf('class="act"'), file);
  }
});

// B9541e8: the install page itself carries no article ask blocks; it kept the store buttons three times.
test('translated get pages: one pair of store buttons per panel, and the iPhone in-app browser line', () => {
  for (const l of ['de', 'es', 'fr', 'id', 'it', 'pt']) {
    const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', l, 'get.html'), 'utf8');
    assert.doesNotMatch(html, /ns-cta:start|static\/ns\/cta\.js|class="ns-ask|class="ns-close/, l);
    const pc = html.slice(html.indexOf('id="computer"'), html.indexOf('id="android"'));
    assert.equal(pc.match(/href="\/go\/(?:play|ios)\//g).length, 3, l);
    assert.match(html, /id="ns-inapp" hidden>[^<]*Safari[^<]*<\/p>/, l);
    assert.deepEqual(pc.match(/data-handoff="\w+"/g), ['data-handoff="email"', 'data-handoff="whatsapp"'], l);
    assert.match(html, /FBAN\|FBAV\|Instagram/, l);
  }
});
