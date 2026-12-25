// Run: node --test tests/venue-request-links.test.js
// Venue owners must be able to reach a request form from the venue pages (B9761f1).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const rd = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

for (const [page, form, thanks] of [
  ["pt/estabelecimentos.html", "pt/add-place.html", "/pt/thanks-add-place.html"],
  ["es/locales.html", "es/add-place.html", "/es/thanks-add-place.html"],
]) {
  test(page + ": the add button opens the request form in its language", () => {
    const button = rd(page).match(/<a class="btn" href="([^"]*)">/g) || [];
    assert.ok(button.includes('<a class="btn" href="/' + form + '">'), button.join(" "));
    assert.ok(rd(form).includes('action="' + thanks + '"'));
  });

  test(form + ": the card link is optional, as on the English form", () => {
    const input = rd(form).match(/<input[^>]*name="card_link"[^>]*>/)[0];
    assert.doesNotMatch(input, /\brequired\b/);
  });
}

test("pt/suporte.html links the venue page", () => {
  assert.ok(rd("pt/suporte.html").includes('href="/pt/estabelecimentos.html"'));
});
