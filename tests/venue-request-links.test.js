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

// The messages and the card link follow the two fields (B51b152, B2a69c7): runs each page's own script.
for (const [page, lang] of [["pt/estabelecimentos.html", "pt"], ["es/locales.html", "es"]]) {
  test(page + ": a typed city gives a link that opens it, and the guest card in this language", () => {
    const html = rd(page), script = html.match(/<script>(\(function[\s\S]*?)<\/script>/)[1];
    assert.ok(html.indexOf("/static/ns/dest.js") < html.indexOf(script));
    const run = (name, city, NSDest = require("../static/ns/dest.js")) => {
      const inputs = [name, city].map((value) => ({ value, addEventListener() {} })), pre = { getAttribute: () => "{name}{link}" }, card = {};
      new Function("document", "window", "NSDest", script)({ querySelectorAll: (q) => (q === "input" ? inputs : q.startsWith("pre") ? [pre] : []), getElementById: () => card }, { NSDest }, NSDest);
      return { link: pre.textContent, q: Object.fromEntries(new URLSearchParams(card.href.split("?")[1])) };
    };
    assert.deepEqual(run(" Casa & Sol ", "Lisboa"), { link: "Casa & Solhttps://nomadswipe.com/go/app/venue/lisboa?d=lisbon", q: { city: "Lisboa", name: "Casa & Sol", lang } });
    assert.equal(run("A$&B", "Paraty").link, "A$&Bhttps://nomadswipe.com/go/app/venue/paraty"); // "$&" stays as typed
    assert.equal(run("A", "Lisboa", null).link, "Ahttps://nomadswipe.com/go/app/venue/lisboa"); // dest.js did not load
    assert.equal(run("A", "").link, "Ahttps://nomadswipe.com/get?s=venue-" + lang);
  });
}

test("the pt and es venue pages ask for the Premium code with the form, in their language (B3dfacf)", () => {
  for (const [page, lang] of [["pt/estabelecimentos.html", "pt"], ["es/locales.html", "es"]]) {
    assert.ok(rd(page).includes('href="/venue-codes.html?lang=' + lang + "&amp;src=venue-" + lang + '"') && !rd(page).includes("mailto:support@nomadswipe.com?subject"), page);
  }
});
