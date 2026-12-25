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

// Buyer and data pages offer venue owners the request form itself (Be26b3c).
for (const [page, form] of [
  ["for-hosts.html", "for-cafes.html"],
  ["for-colivings.html", "for-cafes.html"],
  ["for-guides.html", "for-cafes.html"],
  ["for-travel-agents.html", "for-cafes.html"],
  ["data/coworking-spaces-by-city.html", "for-coworking.html"],
]) {
  test(page + ": links the request form on " + form, () => {
    assert.ok(rd(page).includes('href="/' + form + '#request"'));
    assert.match(rd(form), /<h2 id="request">[\s\S]{0,400}<form[^>]*name="add-place-photo"/);
  });
}

test("every add-place form page offers the coliving type", () => {
  for (const f of ["for-cafes.html", "for-coworking.html", "for-hostels.html", "for-tourism-offices.html", "pt/add-place.html", "es/add-place.html"]) {
    assert.match(rd(f), /name="venue_type"[^\n]*<option value="coliving">/, f);
  }
});
