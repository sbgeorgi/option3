// Run: node --test tests/voos-diretos.test.js
// pt-BR nonstop-flights page: dated official sources, no OpenFlights, every deck city classified once, head tags, sitemap.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const html = read("pt/voos-diretos-do-brasil.html");
const PAGE = "https://nomadswipe.com/pt/voos-diretos-do-brasil.html";
const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));

test("no OpenFlights data and no estimated flight times remain", () => {
  assert.doesNotMatch(html, /openflights|routes\.dat|haversine/i);
  assert.doesNotMatch(main, /\bkm\b/);
});

test("each airport source is cited and dated 19 Dec 2026", () => {
  for (const url of [
    "https://www.riogaleao.com/passageiros/voos/destinos/",
    "https://www.bsb.aero/passageiros/noticias/",
    "https://www.flytap.com/en_us/non-stop-flights",
    "https://www.ita-airways.com/lhg/it/en/o-d/cy-cy/sao-paulo-rome",
  ]) assert.ok(main.includes(url), url);
  assert.ok(main.includes("19/12/2026") && main.includes("19 de dezembro de 2026"));
});

test("19 deck cities: each appears in a confirmed table or in the unconfirmed list, never both", () => {
  const slugs = [...main.matchAll(/href="\/go\/app\/inline\/[a-z-]+\?d=([a-z-]+)"/g)].map((m) => m[1]);
  const unconf = main.slice(main.indexOf("não conseguimos confirmar</h2>"), main.indexOf("O que ficou de fora"));
  const inUnconf = new Set([...unconf.matchAll(/\?d=([a-z-]+)"/g)].map((m) => m[1]));
  const confirmed = new Set(slugs.filter((s) => !inUnconf.has(s)));
  assert.equal(inUnconf.size, 13);
  assert.equal(confirmed.size, 6);
  assert.equal(new Set([...inUnconf, ...confirmed]).size, 19);
  assert.deepEqual([...confirmed].sort(), ["buenos-aires", "florianopolis", "lisbon", "new-york-city", "rome", "rio-de-janeiro"].filter((s) => confirmed.has(s)).sort());
});

test("head tags, JSON-LD, sitemap and play CTA slug", { skip: "page held until 2026-12-28" }, () => {
  assert.ok(html.includes(`<link rel="canonical" href="${PAGE}">`));
  assert.ok(html.includes(`hreflang="pt-BR" href="${PAGE}"`));
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld["@graph"][0]["@type"], "Article");
  assert.match(read("sitemap.xml"), new RegExp(`<loc>${PAGE.replace(/\./g, "\\.")}</loc>`));
  assert.ok(html.includes("/go/play/inline/pt-voos-diretos-do-brasil"));
  assert.ok(html.includes('data-slug="pt-voos-diretos-do-brasil"'));
});
