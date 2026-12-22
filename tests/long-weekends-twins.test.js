// Run: node --test tests/long-weekends-twins.test.js
// pt-BR (BR) and es-419 (LatAm) twins of /data/long-weekends-2027: files exist, hreflang pairs both ways, CSV rows present, sitemap, /go store link.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const B = "https://nomadswipe.com";
const en = read("data/long-weekends-2027.html");
const csv = read("data/long-weekends-2027.csv").split(/\r?\n/);
const TWINS = [
  { file: "pt/data/feriados-prolongados-2027.html", lang: "pt-BR", code: "BR", utm: "feriados-2027", hl: "pt_BR" },
  { file: "es/data/puentes-2027.html", lang: "es-419", code: "MX", utm: "puentes-2027", hl: "es_419" },
];

for (const t of TWINS) {
  test(`${t.file}: exists, hreflang pairs both ways, ${t.code} row, sitemap, /go store link`, () => {
    const html = read(t.file);
    const url = `${B}/${t.file}`;
    assert.match(html, new RegExp(`<html lang="${t.lang}">`));
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
    assert.ok(html.includes(`hreflang="${t.lang}" href="${url}"`), "self alternate");
    assert.ok(html.includes(`hreflang="en" href="${B}/data/long-weekends-2027.html"`), "alternate to EN");
    assert.ok(en.includes(`hreflang="${t.lang}" href="${url}"`), "EN alternate to twin");
    // a row from the CSV (date + local name) must be in the twin: the table is built from it
    const row = csv.map((l) => l.split(",")).find((c) => c[0] === t.code);
    assert.ok(html.includes(`<time datetime="${row[2]}">`), row.join());
    const n = csv.filter((l) => l.startsWith(t.code + ",")).length;
    assert.equal((html.match(new RegExp(`<time datetime="2027-`, "g")) || []).length >= n, true);
    assert.ok(read("sitemap.xml").includes(`<loc>${url}</loc>`));
    // B13b334: store links go through /go/app/<spot>/<lang>-<utm> (go.js routes by device, utm_campaign=<slug>), never straight to Play.
    const slug = t.file.split("/")[0] + "-" + t.utm;
    assert.ok(html.includes(`href="/go/app/top/${slug}"`), "top CTA via /go");
    assert.ok(!/href="https:\/\/play\.google\.com/.test(html), "no direct Play link");
    JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  });
}

test("BR Carnaval is ponto facultativo, not feriado", () => {
  const html = read(TWINS[0].file);
  assert.ok(html.includes("Carnaval (ponto facultativo)") && html.includes("Carnaval não é feriado nacional"));
});
