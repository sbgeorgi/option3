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
