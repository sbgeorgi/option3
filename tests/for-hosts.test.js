// Run: node --test tests/for-hosts.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { slugify, hostSlug, hostLink, BASE } = require("../for-hosts.js");
const destSlug = require("../static/ns/dest.js").slug;
const SLUG = /^[a-z0-9-]{1,80}$/; // go.js

test("host slugs always pass go.js SLUG, so the scan is counted", () => {
  for (const [c, n] of [["Lisbon", ""], ["São Paulo", "Casa Azul!"], ["New York City", "Apt #4B"], ["x".repeat(70), "y".repeat(30)], ["Zürich", "--"]]) {
    const s = hostSlug(c, n);
    assert.match(s, SLUG, `${c}|${n} -> ${s}`);
  }
  assert.equal(hostSlug("São Paulo", "Casa Azul!"), "sao-paulo-casa-azul");
  assert.equal(hostSlug("!!!", ""), "");
  assert.ok("host".match(/^[a-z0-9]{2,12}$/) && BASE === "https://nomadswipe.com/go/app/host/"); // go.js PLACE
});

async function referrer(link) {
  const go = (await import(require("node:url").pathToFileURL(__dirname + "/../netlify/edge-functions/go.js"))).default;
  const ua = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
  const r = await go(new Request(link, { headers: { "user-agent": ua } }), {});
  return new URLSearchParams(new URL(r.headers.get("location")).searchParams.get("referrer"));
}

test("the card link opens its city after install and keeps the counted slug", async () => {
  const d = JSON.parse(fs.readFileSync(__dirname + "/../data/host-card-places.json", "utf8"));
  for (const c of [...Object.keys(d.cities), "São Paulo"]) {
    const link = hostLink(c, "Casa Azul"), ref = await referrer(link);
    assert.equal(new URL(link).pathname, "/go/app/host/" + hostSlug(c, "Casa Azul"));
    assert.equal(ref.get("nsdest"), destSlug(c) || null, c);
    assert.equal(ref.get("utm_campaign"), hostSlug(c, "Casa Azul"), c);
    assert.equal(ref.get("utm_medium"), "host", c);
  }
});

test("a typed city gets the app's own spelling, or no city at all", () => {
  assert.ok(hostLink("New York", "").endsWith("/new-york?d=new-york-city") && hostLink("Lisboa", "").endsWith("/lisboa?d=lisbon"));
  assert.ok(hostLink("Valencia", "").endsWith("/valencia")); // the app's first Valencia is in Venezuela
  const { cityLink, agentLink } = require("../for-travel-agents.js");
  assert.equal(cityLink("Valencia", ""), agentLink("Valencia", ""));
  assert.ok(cityLink("Lisboa", "").endsWith("&d=lisbon"));
});

test("every city card has 12 distinct places", () => {
  const d = JSON.parse(fs.readFileSync(__dirname + "/../data/host-card-places.json", "utf8"));
  assert.ok(Object.keys(d.cities).length >= 5);
  for (const [c, p] of Object.entries(d.cities)) {
    assert.equal(p.length, 12, c);
    assert.equal(new Set(p).size, 12, c);
    assert.ok(p.every((n) => typeof n === "string" && n.length > 1 && n.length < 90), c);
  }
});

test("no city card names a known chain (B521494)", () => {
  const d = JSON.parse(fs.readFileSync(__dirname + "/../data/host-card-places.json", "utf8"));
  const chain = /casa de to[nñ]o|sushi roll|mr\.? sushi|califa|sanborns|\bvips\b|\bra sushi|luke.s lobster|cafe grumpy|ramen danbo/i;
  assert.deepEqual(Object.values(d.cities).flat().filter((n) => chain.test(n)), []);
});
