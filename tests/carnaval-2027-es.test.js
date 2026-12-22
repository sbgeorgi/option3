// Run: node --test tests/carnaval-2027-es.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const html = read("es/carnaval-2027.html");
const PAGE = "https://nomadswipe.com/es/carnaval-2027.html";
const PT = "https://nomadswipe.com/pt/carnaval-2027.html";

test("head: canonical, reciprocal es/pt hreflang, JSON-LD parses", () => {
  assert.ok(html.includes(`<link rel="canonical" href="${PAGE}">`));
  for (const page of [html, read("pt/carnaval-2027.html")]) {
    assert.ok(page.includes(`hreflang="es-419" href="${PAGE}"`));
    assert.ok(page.includes(`hreflang="pt-BR" href="${PT}"`));
  }
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
  assert.equal(JSON.parse(ld)["@graph"][0].inLanguage, "es-419");
});

test("dates, counted app link, sitemap, llms, local links", () => {
  for (const s of ["8 de febrero", "9 de febrero", 'href="/go/app/inline/es-carnaval-2027"', 'data-slug="es-carnaval-2027"']) assert.ok(html.includes(s), s);
  assert.ok(read("sitemap.xml").includes(`<loc>${PAGE}</loc>`));
  assert.ok(read("llms.txt").includes(PAGE));
  for (const [, p] of html.matchAll(/(?:href|src)="\/((?!go\/)[^"#?]+\.[a-z0-9]+)"/g)) assert.ok(fs.existsSync(path.join(__dirname, "..", p)), p);
});
