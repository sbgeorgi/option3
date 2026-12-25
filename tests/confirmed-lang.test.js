// Run: node --test tests/confirmed-lang.test.js
// The page after the sign-up email link: Portuguese and Spanish browsers get their own words and badges, all others the English page as written.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'confirmed.html'), 'utf8');
const src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('cfLead'));
function run(language) {
  const els = {}, el = k => els[k] || (els[k] = {});
  const document = { documentElement: el('html'), querySelector: el, getElementById: k => el('#' + k) };
  vm.runInNewContext(src, { document, navigator: { language } });
  return { els, title: document.title };
}
for (const [lang, h1, open, badge] of [['pt-BR', 'Conta confirmada!', 'Abrir o NomadSwipe', 'pt'], ['pt-PT', 'Conta confirmada!', 'Abrir o NomadSwipe', 'pt'], ['es-MX', '¡Cuenta confirmada!', 'Abrir NomadSwipe', 'es']]) {
  test(lang, () => {
    const { els, title } = run(lang);
    assert.equal(els.h1.textContent, h1);
    assert.ok(title.startsWith(h1));
    assert.equal(els['#cfOpen'].textContent, open);
    assert.ok(els['#cfGet'].textContent.includes(open), 'the install line names the button as written');
    const svg = els['#ios img'].src;
    assert.equal(svg, `/static/ns/app-store-badge-${badge}.svg`);
    assert.ok(fs.existsSync(path.join(__dirname, '..', svg)));
  });
}
for (const lang of ['en-US', 'de-DE', '', undefined]) test(`${lang}: page left as written`, () => assert.equal(run(lang).els.h1, undefined));
test('every id the script writes to is on the page once, and no store link forces English', () => {
  for (const id of ['cfLead', 'cfOpen', 'cfGet', 'play', 'ios']) assert.equal(html.split(`id="${id}"`).length, 2, id);
  assert.ok(!/hl=en/.test(html));
  assert.ok(html.includes('id="cfOpen" href="nomadswipe://"'));
});
