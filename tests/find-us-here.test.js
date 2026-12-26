// Run: node --test tests/find-us-here.test.js   (no network: the search is stubbed)
const test = require("node:test");
const assert = require("node:assert/strict");
const { dom, read } = require("./tool-dom.js");
const { matchPlaces, find, venueLink } = require("../find-us-here.js");

const row = (name, city = "Lisbon") => ({ name, city });
const names = (rows, typed) => matchPlaces(rows, typed, "Lisbon").list.map((p) => p.name);
const deck = [row("Pastéis de Belém"), row("Torre de Belém"), row("Restaurant - Cervejaria Ramiro"), row("Oceanário de Lisboa")];

test("a place is found by name, ignoring case, accents and extra words", () => {
  for (const typed of ["pasteis de belem", "PASTÉIS DE BELÉM", "The Pasteis de Belem, Lisbon", "Pasteis de Belem bakery"]) {
    assert.deepEqual(names(deck, typed), ["Pastéis de Belém"], typed);
  }
  assert.equal(matchPlaces(deck, "pasteis de belem", "lisbon").sure, true);
  assert.deepEqual(names(deck, "ramiro"), ["Restaurant - Cervejaria Ramiro"]);
  assert.equal(matchPlaces(deck, "ramiro", "Lisbon").sure, false, "a part of a name is only offered");
  assert.equal(matchPlaces([row("Bar Sol")], "Cafe Sol", "Lisbon").sure, false);
});

test("several matches are all offered, and another place is not a match", () => {
  const two = matchPlaces([row("Cafe Sol"), row("Sol Hostel"), row("Cafe Lua")], "Sol", "Lisbon");
  assert.deepEqual(two.list.map((p) => p.name), ["Cafe Sol", "Sol Hostel"]);
  assert.equal(two.sure, false);
  assert.deepEqual(names(deck, "Zzyzx Hostel"), []);
  assert.deepEqual(names(deck, "Cafe de Flore"), []);
});

test("an accented name the first ask misses is asked for again", async () => {
  const asked = [];
  const found = await find(async (city, q) => { asked.push(q); return asked.length > 1 ? [row("Oceanário")] : [row("Torre de Belém")]; }, "Lisbon", "oceanario");
  assert.equal(found.sure, true);
  assert.ok(asked[1].split(" ").includes("oceanário"), asked[1]);
});

test("the card's QR is the counted venue link", () => {
  assert.equal(venueLink("Café Sol", "Lisbon"), "https://nomadswipe.com/go/app/venue/cafe-sol-lisbon?d=lisbon");
  assert.equal(venueLink("A$B", "Nowhereville"), "https://nomadswipe.com/go/app/venue/a-b-nowhereville");
});

async function page(rows, name) {
  const t = dom({
    files: ["static/ns/dest.js", "find-us-here.js"],
    globals: {
      qrcode: () => ({ addData() {}, make() {}, createSvgTag: () => "<svg></svg>" }),
      fetch: async () => ({ ok: true, json: async () => rows }),
    },
    setup(el) { el("fu-city").value = "Lisbon"; el("fu-name").value = name; el("fu-out").hidden = true; el("fu-miss").hidden = true; },
  });
  t.el("fu-form").fire("submit");
  for (let i = 0; i < 4; i++) await t.settle();
  return t.el;
}

test("a listed place gets a card", async () => {
  const el = await page(deck, "pasteis de belem");
  assert.equal(el("fu-out").hidden, false);
  const text = el("fu-card").textContentAll;
  for (const s of ["Pastéis de Belém", "Lisbon", "Find us on NomadSwipe", "/go/app/venue/pasteis-de-belem-lisbon?d=lisbon"]) assert.ok(text.includes(s), s);
  const claim = new URL(el("fu-claim").href, "https://nomadswipe.com");
  assert.deepEqual([claim.pathname, claim.hash, claim.searchParams.get("place"), claim.searchParams.get("city")], ["/add-place.html", "#claim", "Pastéis de Belém", "Lisbon"]);
});

test("a place that is not found gets the request forms, no card and no claim that it is listed", async () => {
  const el = await page(deck, "Zzyzx Hostel");
  assert.equal(el("fu-out").hidden, true);
  assert.equal(el("fu-miss").hidden, false);
  assert.match(el("fu-status").textContent, /^We could not find “Zzyzx Hostel” in Lisbon\./);
  const html = read("find-us-here.html");
  for (const f of ["for-hostels", "for-cafes", "add-place"]) assert.ok(html.includes(`href="/${f}.html"`), f);
  assert.match(html, /<meta name="robots" content="noindex,follow">/);
});
