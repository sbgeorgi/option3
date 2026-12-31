// "Embed this trip" on /t/<token>: the button appears on a normal link only, ?embed=1 draws the map instead [B29de0e].
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

async function run(url, { found = true, copies = true, up = true } = {}) {
  const els = {}, head = [], cls = [];
  const el = () => ({ style: {}, classList: { add: c => cls.push(c) }, addEventListener() {}, querySelector: () => ({}), appendChild() {}, setAttribute() {}, hidden: true });
  const get = id => (els[id] = els[id] || el());
  const doc = { getElementById: get, querySelectorAll: () => [], querySelector: el, documentElement: el(), createElement: el, execCommand: () => copies, head: { appendChild: e => head.push(e) } };
  const loc = new URL('https://nomadswipe.com' + url);
  const ctx = {
    document: doc, navigator: { userAgent: 'Windows', maxTouchPoints: 0 }, location: loc, localStorage: { getItem: () => null, setItem() {} }, URL, URLSearchParams,
    nsStopMaps: { render: () => 0, googleUrl: () => '' },
    fetch: async () => ({ ok: up, json: async () => found && ({ title: 'Trip', place_count: 1, destination_names: ['Lisbon'], stops: [] }) }),
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext([...read('t/index.html').matchAll(/<script>\s*(\(function \(\) \{[\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('setupEmbed')), ctx);
  await new Promise(r => setTimeout(r, 20));
  if (get('copyembed').onclick) { get('embedcode').select = () => {}; get('copyembed').onclick(); await new Promise(r => setTimeout(r, 20)); }
  return { mapShown: get('map').style.display !== 'none', said: get('copymsg').textContent, button: !get('embedbtn').hidden, code: get('embedcode').value, map: head.some(e => /leaflet/.test(e.src || '')), embedClass: cls.includes('embed'), pow: get('pow').href };
}

test('a trip link offers the snippet, which frames the same trip with ?embed=1', async () => {
  const r = await run('/t/SECRETtoken1');
  assert.ok(r.button);
  assert.match(r.code, /<iframe src="https:\/\/nomadswipe\.com\/t\/SECRETtoken1\?embed=1"/);
  assert.equal(r.map, false);
});
test('a plan-together link never offers it: that token lets people edit the trip', async () => {
  assert.equal((await run('/t/SECRETtoken1?join=1')).button, false);
});
test('?embed=1 shows the map and no button', async () => {
  const r = await run('/t/SECRETtoken1?embed=1');
  assert.deepEqual([r.button, r.map, r.embedClass], [false, true, true]);
  assert.equal(r.pow, '/t/SECRETtoken1?utm_source=embed_trip&utm_medium=embed');
});
test('an expired embed hides the empty map', async () => {
  assert.equal((await run('/t/SECRETtoken1?embed=1', { found: null })).mapShown, false);
  assert.equal((await run('/t/SECRETtoken1?embed=1', { up: false })).mapShown, false);
  assert.equal((await run('/t/SECRETtoken1?embed=1')).mapShown, true);
});
test('says Copied only when the copy went through', async () => {
  assert.equal((await run('/t/SECRETtoken1')).said, 'Copied.');
  assert.match((await run('/t/SECRETtoken1', { copies: false })).said, /did not work/);
});
test('any site may frame /t/, and embed mode beats the language rules', () => {
  assert.match(read('netlify.toml').replace(/\r/g, ''), /for = "\/t\/\*"\n\s*\[headers\.values\]\n\s*Content-Security-Policy = "frame-ancestors \*"/);
  const rules = read('_redirects').split(/\r?\n/).filter(l => l.startsWith('/t/*'));
  assert.match(rules[0], /embed=1/);
});
