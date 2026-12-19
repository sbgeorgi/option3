// Run: node --test tests/pt-privacidade.test.js
// /pt/privacidade.html is the pt-BR privacy policy: hreflang pair with /privacypolicy.html, English-prevails notice,
// LGPD art. 18 summary with controller, deletion route and contact, same 17 sections as the English page, linked from pt/get.html.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const PT = "https://nomadswipe.com/pt/privacidade.html";
const EN = "https://nomadswipe.com/privacypolicy.html";

test("pt/privacidade.html and privacypolicy.html are an hreflang pair", () => {
  const pt = read("pt/privacidade.html"), en = read("privacypolicy.html");
  for (const html of [pt, en]) {
    assert.ok(html.includes(`<link rel="alternate" hreflang="pt-BR" href="${PT}"`));
    assert.ok(html.includes(`<link rel="alternate" hreflang="en" href="${EN}"`));
  }
  assert.ok(pt.includes(`<link rel="canonical" href="${PT}">`));
  assert.ok(pt.includes('<html lang="pt-BR">'));
});

test("pt policy keeps the English section ids and the LGPD summary", () => {
  const pt = read("pt/privacidade.html"), en = read("privacypolicy.html");
  const ids = (h) => [...h.matchAll(/<h2 id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids(pt).filter((i) => i !== "lgpd"), ids(en));
  assert.ok(ids(pt).includes("lgpd"));
  const lgpd = pt.split('id="lgpd"')[1].split('id="who-we-are"')[0];
  for (const s of ["NomadSwipe LLC", "75 E 3rd St, Ste 7", "art. 18", "13.709/2018", "privacy@nomadswipe.com", "/account-deletion.html", "ANPD"])
    assert.ok(lgpd.includes(s), `LGPD summary lacks ${s}`);
  assert.match(pt, /A versão em inglês prevalece/);
});

test("pt/get.html footer links the pt policy; sitemap lists it", () => {
  assert.ok(read("pt/get.html").includes('<a href="/pt/privacidade.html">Privacidade</a>'));
  assert.ok(read("sitemap.xml").includes(`<loc>${PT}</loc>`));
});
