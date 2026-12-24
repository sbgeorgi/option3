// Run: node --test tests/for-hosts.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { slugify, hostSlug, hostLink, cardText, langFor, BASE } = require("../for-hosts.js");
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

test("the card speaks the guest's language: preset from the city, every string translated, names kept as typed (B6c5f90)", () => {
  assert.deepEqual(["Mexico City", "Bogotá", "São Paulo", "Lisbon", ""].map(langFor), ["es", "es", "pt", "en", "en"]);
  const en = cardText("en", "Mexico City", "Casa $& Azul", "u"), es = cardText("es", "Mexico City", "Casa $& Azul", "u"), pt = cardText("pt", "Mexico City", "Casa", "u");
  assert.equal(en.hiAt, "Welcome to Casa $& Azul");
  assert.equal(es.hiAt, "Casa $& Azul te da la bienvenida");
  assert.equal(es.title, "12 lugares para probar en Ciudad de México");
  assert.equal(pt.scan, "Escaneie e deslize pelos lugares de Cidade do México");
  assert.equal(pt.lang, "pt-BR");
  for (const k of Object.keys(en).filter((k) => k !== "lang")) assert.ok(es[k] !== en[k] && pt[k] !== en[k], k);
  assert.equal(cardText("xx", "Lisbon", "", "u").title, "12 places to try in Lisbon");
  assert.ok(fs.readFileSync(__dirname + "/../for-hosts.html", "utf8").includes('id="hc-lang"'));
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
