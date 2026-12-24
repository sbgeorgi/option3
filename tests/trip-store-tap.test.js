// After a store tap, the next visit to the same trip or match link puts Open above the badges (B2a46c6).
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', ANDROID = 'Mozilla/5.0 (Linux; Android 14) Mobile', PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
function run(file, url, userAgent, localStorage) {
  const src = [...fs.readFileSync(path.join(__dirname, '..', file), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]).find(x => x.includes("$('open').href"));
  const els = {}, moved = [];
  const el = id => els[id] || (els[id] = { style: {}, textContent: '', on: {}, classList: { add() {} }, setAttribute() {}, appendChild() {}, addEventListener(k, f) { this.on[k] = f; } });
  const pair = { style: {}, parentNode: { insertBefore: (a, b) => moved.push(a === els.open && b === pair) } };
  vm.runInNewContext(src, { document: { getElementById: el, documentElement: el('root'), querySelector: () => pair, querySelectorAll: () => [], createElement: () => el('new') }, window: {}, encodeURIComponent, localStorage,
    navigator: { userAgent, maxTouchPoints: userAgent === PC ? 0 : 5 }, location: { pathname: url, search: '', origin: 'https://nomadswipe.com' }, fetch: () => new Promise(() => {}) });
  return { els, moved };
}
const store = () => { const s = {}; return { getItem: k => (k in s ? s[k] : null), setItem(k, v) { s[k] = v; } }; };
for (const d of ['', 'es/', 'pt/']) for (const [k, a, b] of [['t', 'abcdefgh12', 'zzzzzzzz99'], ['m', 'abcdef0123', '0123456789']]) test(d + k, () => {
  const go = (code, ua, ls) => run(d + k + '/index.html', '/' + k + '/' + code, ua, ls);
  const ls = store();
  const first = go(a, ANDROID, ls);
  assert.deepEqual(first.moved, []);
  first.els.play.on.click();
  const back = go(a, ANDROID, ls);
  assert.deepEqual(back.moved, [true]);
  assert.match(back.els.open.className, /btn-coral/);
  assert.match(back.els.open.textContent, /Installed\?|instalaste\?|instalou\?/);
  assert.deepEqual(go(b, ANDROID, ls).moved, [], 'another link is unchanged');
  assert.deepEqual(go(a, PC, ls).moved, [], 'a computer has no app to open');
  assert.deepEqual(go(a, IPHONE, ls).moved, k === 't' ? [true] : [], 'iPhone matches stay as they are (B030384)');
  assert.deepEqual(go(a, ANDROID, { getItem() { throw new Error('blocked'); } }).moved, []);
});
