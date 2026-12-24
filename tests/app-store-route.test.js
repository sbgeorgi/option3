// Run: node --test tests/app-store-route.test.js
// B80fba1: the pt/es calculators and the press pages carry the Smart App Banner meta and cta.js; the pt/es install buttons use the device-aware /go/app link.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const BUTTONS = {
  "pt/calculadora-schengen.html": "pt-calculadora-schengen",
  "es/calculadora-schengen.html": "es-calculadora-schengen",
  "pt/calculadora-esim.html": "pt-calculadora-esim",
  "pt/power-bank-aviao.html": "pt-power-bank-aviao",
  "pt/lista-de-mala.html": "pt-lista-de-mala",
  "es/convertidor-de-moneda.html": "es-convertidor-de-moneda",
  "pt/validade-do-passaporte.html": "pt-validade-do-passaporte",
  "id/libur-panjang-2027.html": "id-libur-panjang-2027",
  "es/apps-transporte-barcelona.html": "es-apps-transporte-barcelona",
  "pt/apps-transporte-lisboa.html": "pt-apps-transporte-lisboa",
  "pt/data/travel-planning-statistics.html": "pt-travel-planning-statistics",
};
const SCRIPT_ONLY = { "press.html": "press", "press/faq.html": "press-faq", "press/ideas.html": "press-ideas" };

for (const f of ["power-bank-check.html", ...Object.keys(BUTTONS), ...Object.keys(SCRIPT_ONLY)]) {
  test(`${f} has the app-id banner meta once, pointing at its own canonical`, () => {
    const t = read(f);
    assert.equal((t.match(/name="apple-itunes-app"/g) || []).length, 1);
    const canon = /rel="canonical" href="([^"]+)"/.exec(t)[1];
    assert.ok(t.includes(`content="app-id=6825559595, app-argument=${canon}"`));
  });
}

for (const [f, slug] of Object.entries({ ...BUTTONS, ...SCRIPT_ONLY })) {
  test(`${f} loads cta.js with its own slug once`, () => {
    const t = read(f);
    assert.equal((t.match(/static\/ns\/cta\.js/g) || []).length, 1);
    assert.ok(t.includes(`data-slug="${slug}"`));
  });
}

for (const [f, slug] of Object.entries(BUTTONS)) {
  test(`${f} install button goes through /go/app, not straight to the Get page`, () => {
    const t = read(f);
    assert.ok(t.includes(`href="/go/app/inline/${slug}"`));
    assert.ok(!/class="btn" href="\/(pt|es)\/get\.html"/.test(t));
    if (f.includes("schengen")) assert.ok(t.includes(`href: "/go/app/result/${slug}"`));
  });
}
