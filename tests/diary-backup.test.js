// B161cd8: the web diary's trip file. A bad file never touches a saved trip. node tests/diary-backup.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('travel-diary.html');
const tag = html.indexOf('src="/static/ns/diary-backup.js"');
assert.ok(tag > 0 && tag < html.indexOf('src="/_expo/static/js/web/'), 'tag before the app bundle, so ?restore is read first');

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const KEY = 'diary_guest_trip_v1', SEEN = 'diary_guest_trip_seen';
const lisbon = { id: '1', name: 'Lisbon', country: 'pt', state: null, latitude: 38.7, longitude: -9.1, population: 500000 };
const porto = { ...lisbon, id: '2', name: 'Porto' };
const tripOf = (...stops) => JSON.stringify({ stops, save: false });
const fileOf = (stops) => JSON.stringify({ app: 'nomadswipe-trip', v: 1, stops });
const old = String(Date.now() - 6 * 864e5);

function page({ store = {}, ua = SAFARI, vendor = 'Apple Computer, Inc.', language = 'en-US', search = '', yes = true, share = async () => {} } = {}) {
  const out = { store: { ...store }, alerts: 0, asks: 0, reloaded: false, downloads: [], shared: [] };
  const el = (name) => ({ name, children: [], style: { setProperty() {} }, classList: { toggle() {} }, on: {}, offsetHeight: 40, textContent: '',
    appendChild(c) { this.children.push(c); c.parent = this; }, insertBefore(c) { this.children.unshift(c); c.parent = this; },
    remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); }, addEventListener(e, f) { this.on[e] = f; },
    click() { if (this.download) out.downloads.push(this.href); if (this.on.click) this.on.click(); } });
  const body = el('body'), document = { body, head: el('head'), documentElement: el('html'), createElement: el };
  const localStorage = { getItem: (k) => (k in out.store ? out.store[k] : null), setItem: (k, v) => { out.store[k] = String(v); }, removeItem: (k) => { delete out.store[k]; } };
  let tick;
  new Function('document', 'navigator', 'location', 'localStorage', 'alert', 'confirm', 'setInterval', 'setTimeout', 'URL', 'File', read('static/ns/diary-backup.js'))(
    document, { userAgent: ua, vendor, language, share: (d) => { out.shared.push(d); return share(); }, canShare: () => true },
    { search, pathname: '/travel-diary', replace: () => { out.reloaded = true; } }, localStorage, () => out.alerts++, () => { out.asks++; return yes; },
    (f) => { tick = f; }, () => {}, { createObjectURL: (f) => f.parts.join(''), revokeObjectURL() {} },
    function (parts) { this.parts = parts; });
  const bar = () => body.children.find((c) => c.id === 'ns-backup');
  const buttons = () => (bar() ? bar().children.filter((c) => c.name === 'button') : []);
  const open = async (text, size = text.length) => {
    const input = bar().children.find((c) => c.name === 'input');
    input.files = [{ size, text: async () => text }];
    input.on.change();
    await new Promise(setImmediate);
  };
  return Object.assign(out, { bar, buttons, open, tick: () => tick() });
}

(async () => {
  // Day rule: a new trip is stamped and left alone; from day 5 the warning shows with both buttons.
  let p = page({ store: { [KEY]: tripOf(lisbon) } });
  assert.strictEqual(p.bar(), undefined);
  assert.ok(Number(p.store[SEEN]) > 0);
  p = page({ store: { [KEY]: tripOf(lisbon), [SEEN]: old } });
  assert.deepStrictEqual(p.buttons().map((b) => b.textContent), ['Download trip file', 'Share trip file']);
  p.buttons()[0].click();
  assert.deepStrictEqual(JSON.parse(p.downloads[0]), JSON.parse(fileOf([lisbon])));
  // The file is kept (downloaded or shared): the warning rests for another FROM_DAY days. A cancelled share keeps it.
  assert.strictEqual(p.bar(), undefined);
  for (const [share, gone] of [[async () => {}, true], [async () => { throw new Error('AbortError'); }, false]]) {
    p = page({ store: { [KEY]: tripOf(lisbon), [SEEN]: old }, share });
    p.buttons()[1].click();
    await new Promise(setImmediate);
    assert.strictEqual(!p.bar(), gone);
    assert.strictEqual(p.shared[0].files.length, 1);
  }
  p.store[KEY] = undefined; delete p.store[KEY]; p.tick();
  assert.strictEqual(p.buttons()[0].textContent, 'Open a saved trip file');
  assert.strictEqual(p.store[SEEN], undefined);
  // Languages the page has.
  assert.strictEqual(page({ language: 'pt-BR' }).buttons()[0].textContent, 'Abrir uma viagem salva');
  assert.strictEqual(page({ language: 'pt-BR', store: { nomadswipe_language_v1: 'es' } }).buttons()[0].textContent, 'Abrir un viaje guardado');
  // Nothing for signed-in people or browsers without the 7-day rule, unless ?restore asks.
  assert.strictEqual(page({ store: { 'sb-xthxuinnbudldwklxlyr-auth-token': '{}', [KEY]: tripOf(lisbon), [SEEN]: old } }).bar(), undefined);
  const chrome = { ua: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36', vendor: 'Google Inc.' };
  assert.strictEqual(page({ ...chrome, store: { [KEY]: tripOf(lisbon), [SEEN]: old } }).bar(), undefined);
  assert.strictEqual(page(chrome).bar(), undefined);
  assert.ok(page({ ...chrome, search: '?restore' }).bar());
  // The address sent with the file opens a file, also when the 5-day warning is due.
  assert.strictEqual(page({ store: { [KEY]: tripOf(lisbon), [SEEN]: old }, search: '?restore' }).buttons()[0].textContent, 'Open a saved trip file');

  // A good file into an empty browser.
  p = page();
  await p.open(fileOf([lisbon, porto]));
  assert.deepStrictEqual(JSON.parse(p.store[KEY]), { stops: [lisbon, porto], save: false });
  assert.ok(p.reloaded && !p.asks && !p.alerts);
  // Bad files never touch a saved trip.
  const kept = tripOf(porto);
  const bad = ['', 'not json', 'null', '[]', '{"stops":[]}', fileOf([]), fileOf('x'), fileOf([lisbon, { id: '3' }]), fileOf([null]),
    fileOf([{ ...lisbon, latitude: '1' }]), fileOf([{ ...lisbon, latitude: 999 }]), fileOf([{ ...lisbon, longitude: 1e300 }]), fileOf(Array(5).fill(lisbon)), JSON.stringify({ stops: [lisbon] })];
  for (const text of bad) {
    p = page({ store: { [KEY]: kept }, search: '?restore' });
    await p.open(text);
    assert.strictEqual(p.store[KEY], kept, text);
    assert.ok(p.alerts === 1 && !p.reloaded, text);
  }
  p = page({ store: { [KEY]: kept }, search: '?restore' });
  await p.open(fileOf([lisbon]), 1e6);
  assert.strictEqual(p.store[KEY], kept);
  // A good file over a saved trip asks first.
  p = page({ store: { [KEY]: kept }, search: '?restore', yes: false });
  await p.open(fileOf([lisbon]));
  assert.ok(p.store[KEY] === kept && p.asks === 1);
  // Session fields in a file are dropped.
  p = page();
  await p.open(JSON.stringify({ app: 'nomadswipe-trip', stops: [lisbon], tripId: 'x', save: true }));
  assert.deepStrictEqual(JSON.parse(p.store[KEY]), { stops: [lisbon], save: false });
  console.log('diary-backup ok');
})().catch((e) => { console.error(e); process.exit(1); });
