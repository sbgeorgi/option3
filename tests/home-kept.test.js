// Bd04151 home end card lists the visitor's saves; Bb97512 the web app pages keep the App Store banner after an export.
// Run: NODE_PATH=<a checkout with jsdom>/node_modules node --test tests/home-kept.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

for (const f of ['travel-diary', 'discover', 'swiper']) test(`${f}.html has one App Store banner in its head`, () => {
  assert.strictEqual(read(f + '.html').split('</head>')[0].split('<meta name="apple-itunes-app" content="app-id=6825559595').length, 2);
});

test('deck: fewer places than visible cards are dealt once, then the end card', () => {
  const { JSDOM } = require('jsdom');
  for (const [n, want] of [[0, 'end'], [1, 'a end'], [2, 'a b end'], [3, 'a b c'], [8, 'a b c']]) {
    const w = new JSDOM('<div id="s"></div>', { runScripts: 'outside-only' }).window;
    w.matchMedia = () => ({ matches: false });
    w.eval(read('static/ns/home/deck-core.js'));
    w.n = n;
    w.eval(`var mk = t => { var e = document.createElement('article'); e.textContent = t; return e; };
      NSDeck(document.getElementById('s'), 'abcdefgh'.slice(0, n).split('').filter(Boolean), { render: mk, renderEnd: () => mk('end') });`);
    assert.strictEqual([...w.document.querySelectorAll('article')].reverse().map(e => e.textContent).join(' '), want);
  }
});

function endCard(saves) {
  const { JSDOM } = require('jsdom');
  const src = read('index.html').match(/var own = \[\];[\s\S]*?(?=\n\s*function onEnd\()/)[0];
  const w = new JSDOM('<article class="card end"><p>Plan your own city in the app</p></article>', { runScripts: 'outside-only' }).window;
  w.saves = saves;
  w.eval(`${src}; own = saves; keepList(document.querySelector('.end'));`);
  return w.document.querySelector('.end');
}
test('no own save: the card stays as it was', () => {
  const el = endCard([]);
  assert.strictEqual(el.textContent, 'Plan your own city in the app');
  assert.strictEqual(el.querySelector('a'), null);
});
test('saves: names on the card, map links and the counted link in both messages', () => {
  const el = endCard([{ title: 'Tom & <b>Co</b>', city: 'Porto' }, { title: 'MALBA', city: 'Buenos Aires' }]);
  assert.strictEqual(el.querySelector('p').textContent, 'You saved 2 places');
  assert.strictEqual(el.querySelector('.names').textContent, 'Tom & <b>Co</b>, MALBA');
  assert.strictEqual(el.querySelector('b'), null);
  const [wa, mail] = [...el.querySelectorAll('a')].map(a => new URL(a.href));
  assert.strictEqual(wa.searchParams.get('text'), mail.searchParams.get('body'));
  assert.ok(wa.searchParams.get('text').includes('query=' + encodeURIComponent('MALBA Buenos Aires')));
  assert.ok(wa.searchParams.get('text').endsWith('NomadSwipe: https://nomadswipe.com/go/app/keep/home'));
});
