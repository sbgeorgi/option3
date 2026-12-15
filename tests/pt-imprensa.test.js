// Run: node --test tests/pt-imprensa.test.js
// /pt/imprensa.html exists, is hreflang-paired with /press.html, links the pt-BR kit and is in the sitemap.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const PT = "https://nomadswipe.com/pt/imprensa.html";
const EN = "https://nomadswipe.com/press.html";

test("pt/imprensa.html and press.html are an hreflang pair", () => {
  const pt = read("pt/imprensa.html"), en = read("press.html");
  for (const html of [pt, en]) {
    assert.ok(html.includes(`<link rel="alternate" hreflang="pt-BR" href="${PT}"`));
    assert.ok(html.includes(`<link rel="alternate" hreflang="en" href="${EN}"`));
  }
  assert.ok(pt.includes(`<link rel="canonical" href="${PT}">`));
  assert.ok(pt.includes('<html lang="pt-BR">'));
});

test("pt page has the five dated figures, the pt-BR PDF and the pt Play link", () => {
  const pt = read("pt/imprensa.html");
  const nums = pt.split('id="numeros"')[1].split('id="kit"')[0];
  assert.equal((nums.match(/<li>/g) || []).length, 5);
  assert.equal((nums.match(/Citar como:/g) || []).length, 3); // long-weekends page has no cite line
  assert.ok(pt.includes("press-kit-2026-12.pt-BR.pdf"));
  assert.match(pt, /play\.google\.com\/store\/apps\/details\?id=com\.gchertkov\.SwipeNomad&amp;hl=pt_BR&amp;utm_source=press/);
  assert.ok(fs.existsSync(path.join(root, "press/nomadswipe-press-kit-2026-12.pt-BR.pdf")));
});

test("sitemap lists the pt page", () => {
  assert.ok(read("sitemap.xml").includes(`<loc>${PT}</loc>`));
});
