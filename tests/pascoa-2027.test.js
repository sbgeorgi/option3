// Run: node --test tests/pascoa-2027.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const PT = "https://nomadswipe.com/pt/pascoa-2027.html";
const html = read("pt/pascoa-2027.html");

test("dates, JSON-LD, reciprocal hreflang, sitemap, llms, device-aware app links", () => {
  assert.equal(new Date(Date.UTC(2027, 2, 28)).getUTCDay(), 0); // Easter Sunday
  assert.equal(new Date(Date.UTC(2027, 4, 27)).getUTCDay(), 4); // Corpus Christi, Thursday
  JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  for (const page of [html, read("es/semana-santa-2027.html")])
    for (const lang of ["pt-BR", "es-419"]) assert.match(page, new RegExp(`hreflang="${lang}" href="https://nomadswipe.com/`));
  assert.ok(read("es/semana-santa-2027.html").includes(`hreflang="pt-BR" href="${PT}"`));
  assert.ok(read("sitemap.xml").includes(`<loc>${PT}</loc>`));
  assert.ok(read("llms.txt").includes(PT));
  assert.equal((html.match(/href="\/go\/app\/(header|inline)\/pt-pascoa-2027"/g) || []).length, 2);
});
