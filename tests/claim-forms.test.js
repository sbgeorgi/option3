// The pt and es claim forms offer the same choices as the English one (B412d20); the Spanish get page reaches the venue page (B808618).
// Run: node --test tests/claim-forms.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const claim = f => read(f).match(/<form\b[^>]*name="claim-place"[\s\S]*?<\/form>/)[0];
const fields = f => new Map([...claim(f).matchAll(/<(?:input|select|textarea)\b[^>]*\bname="([^"]+)"[^>]*>/g)].map(m => [m[1], m[0]]));

for (const f of ["pt/add-place.html", "es/add-place.html"]) {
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
