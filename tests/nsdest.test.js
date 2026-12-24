// Run: node --test tests/nsdest.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const D = require("../static/ns/dest.js");

const HERO = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&utm_source=nomadswipe.com&utm_medium=landing&utm_campaign=hero&referrer=utm_source%3Dnomadswipe.com%26utm_medium%3Dlanding%26utm_campaign%3Dhero";

test("slug folds accents and aliases, and is empty for cities the app lacks", () => {
  assert.equal(D.slug("Lisbon"), "lisbon");
  assert.equal(D.slug("Kraków"), "krakow");
  assert.equal(D.slug("New York"), "new-york-city");
  assert.equal(D.slug("Buenos Aires"), "buenos-aires");
  assert.equal(D.slug("Atlantis"), "");
  assert.equal(D.slug(""), "");
});

test("href adds nsdest inside the url-encoded Play referrer, and /go/ links get a query", () => {
  const u = D.href(HERO, "New York");
  assert.ok(u.endsWith("%26utm_campaign%3Dhero%26nsdest%3Dnew-york-city"));
  assert.equal(decodeURIComponent(new URL(u).searchParams.get("referrer")), "utm_source=nomadswipe.com&utm_medium=landing&utm_campaign=hero&nsdest=new-york-city");
  assert.equal(D.href("/go/play/result/currency", "Tokyo"), "/go/play/result/currency?nsdest=tokyo");
  assert.equal(D.href(HERO, "Atlantis"), HERO);
});

test("every country gateway and layover and currency city is a slug the app knows", () => {
  const root = path.join(__dirname, "..");
  const cc = fs.readFileSync(path.join(root, "country-card.js"), "utf8");
  const gateway = [...cc.match(/var GATEWAY = \{([^}]*)\}/)[1].matchAll(/: "([^"]+)"/g)].map((m) => m[1]);
  const lay = Object.keys(JSON.parse(fs.readFileSync(path.join(root, "data", "layover.json"), "utf8")).cities);
  const places = JSON.parse(fs.readFileSync(path.join(root, "static", "ns", "home", "places.json"), "utf8")).map((p) => p.city);
  const fx = [...fs.readFileSync(path.join(root, "currency.js"), "utf8").matchAll(/\['([^']+)', '[A-Z]{3}'\]/g)].map((m) => m[1]);
  assert.ok(gateway.length > 30 && fx.length === 20);
  for (const c of [...gateway, ...lay, ...places, ...fx]) assert.ok(D.slug(c), c);
});

test("apply rewrites from the original href each time and restores it for an unknown city", () => {
  const a = { _h: HERO, dataset: {}, getAttribute() { return this._h; }, setAttribute(_, v) { this._h = v; } };
  global.document = { querySelectorAll: () => [a] };
  D.apply("Lisbon"); D.apply("Tokyo");
  assert.ok(a._h.endsWith("%26nsdest%3Dtokyo") && !a._h.includes("lisbon"));
  D.apply("");
  assert.equal(a._h, HERO);
  delete global.document;
});
