// Run: node --test tests/wanderlog-local-prices.test.js
// B874c9b: the Wanderlog worth-it page shows dated local-currency prices, and its pt/es boxes link to the matching /get pages.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "..", "alternatives", "is-wanderlog-worth-it.html"), "utf8");

test("R$ and MX$ prices carry the ECB rate date and match USD 39.99 at the cited rates", () => {
  assert.ok((html.match(/R\$/g) || []).length >= 1);
  assert.match(html, /14 de dezembro de 2026/);
  const eur = 39.99 / 1.0754; // USD per EUR, ECB 2026-12-14
  assert.equal(Math.round(eur * 6.2002), 231);
  assert.equal(Math.round(eur * 21.4352), 797);
  assert.ok(html.includes("R$ 231") && html.includes("MX$ 797"));
});

test("pt and es boxes send readers to their /get page", () => {
  assert.match(html, /<div class="note" lang="pt-BR">[\s\S]*?href="\/pt\/get\.html"[\s\S]*?<\/div>/);
  assert.match(html, /<div class="note" lang="es-419">[\s\S]*?href="\/es\/get\.html"[\s\S]*?<\/div>/);
});
