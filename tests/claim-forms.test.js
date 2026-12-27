// The pt and es claim forms offer the same choices as the English one (B412d20); the Spanish get page reaches the venue page (B808618).
// Run: node --test tests/claim-forms.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const claim = f => read(f).match(/<form\b[^>]*name="claim-place"[\s\S]*?<\/form>/)[0];
const fields = f => new Map([...claim(f).matchAll(/<(?:input|select|textarea)\b[^>]*\bname="([^"]+)"[^>]*>/g)].map(m => [m[1], m[0]]));

for (const f of ["add-place.html", "pt/add-place.html", "es/add-place.html"]) {
  test(`${f}: same claim fields, values and required ticks as for-cafes`, () => {
    const en = fields("for-cafes.html"), other = fields(f);
    for (const [name, tag] of en) {
      assert.ok(other.has(name), name + " is missing");
      if (/type="checkbox"/.test(tag)) assert.equal(other.get(name).match(/value="([^"]*)"/)[1], tag.match(/value="([^"]*)"/)[1], name);
      assert.equal(/\brequired\b/.test(other.get(name)), /\brequired\b/.test(tag), name + " required");
      if (/type="hidden"/.test(tag) && name !== "locale") assert.equal(other.get(name).match(/value="([^"]*)"/)[1], tag.match(/value="([^"]*)"/)[1], name);
    }
    const options = p => [...claim(p).matchAll(/<option value="([^"]*)"/g)].map(m => m[1]);
    assert.deepEqual(options(f), options("for-cafes.html"));
  });
}

test("the Spanish get page links the Spanish venue page", () => assert.match(read("es/get.html"), /href="\/es\/locales\.html"/));

test("the app's invite link opens the claim form in each language, before the /get rules (B583241)", () => {
  const rules = read("_redirects").split(/\r?\n/);
  const first = rules.findIndex(r => /^\/get\s+\//.test(r));
  for (const dir of ["pt/", "es/", ""]) {
    const i = rules.findIndex(r => /^\/get\s+s=user-invite\s/.test(r) && r.includes(` /${dir}add-place.html#claim `));
    assert.ok(i >= 0 && i < first, dir || "en");
    assert.match(read(dir + "add-place.html"), /<(?:h2|details) id="claim">/);
  }
});

// B2a5444: a place picked on find-us-here arrives in the claim form as text, cut to the field's own limit, never over typed text.
test('add-place.html: ?place= and ?city= fill the claim form', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'add-place.html'), 'utf8');
  const script = [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('claim_place_name'));
  const run = (search, typed = '') => {
    const f = {};
    for (const id of ['claim_place_name', 'claim_city']) {
      const tag = src.match(new RegExp('<input id="' + id + '"[^>]*>'))[0];
      f[id] = { value: typed, maxLength: Number(tag.match(/maxlength="(\d+)"/)[1]) };
    }
    for (const id of ['place_name', 'city']) f[id] = { value: '', maxLength: -1 }; // the add form below is filled too (B503b2d)
    require('vm').runInNewContext(script, { URLSearchParams, location: { search }, document: { getElementById: id => f[id] } });
    if (!typed) assert.deepEqual([f.place_name.value, f.city.value], [f.claim_place_name.value, f.claim_city.value]);
    return [f.claim_place_name.value, f.claim_city.value];
  };
  assert.deepEqual(run('?place=Caf%C3%A9+%3Cb%3E&city=Lisbon'), ['Café <b>', 'Lisbon']);
  assert.equal(run('?place=' + 'a'.repeat(500))[0].length, 120);
  assert.deepEqual(run('?place=X&city=Y', 'typed'), ['typed', 'typed']);
  assert.deepEqual(run(''), ['', '']);
});
