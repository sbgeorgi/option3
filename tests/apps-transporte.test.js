// Run: node --test tests/apps-transporte.test.js
// B42e326: es-ES Barcelona and pt-BR Lisbon "which transport apps" answer pages: head, FAQ JSON-LD equals visible FAQ, sourced prices, CTA/QR, sitemap and llms entries.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const PAGES = [
  { f: "es/apps-transporte-barcelona.html", lang: "es-ES", slug: "es-apps-transporte-barcelona", facts: ["2,90 €", "13 €", "12,50 €", "122 lugares", "TMB App", "18 de diciembre de 2026", "no calcula rutas en transporte público"] },
  { f: "pt/apps-transporte-lisboa.html", lang: "pt-BR", slug: "pt-apps-transporte-lisboa", facts: ["€1,90", "€7,25", "€1,72", "287 lugares", "app navegante", "18 de dezembro de 2026", "não calcula rotas de transporte público"] },
];
const strip = (s) => s.replace(/<[^>]+>/g, "").replace(/&rsquo;/g, "’").replace(/&ldquo;|&rdquo;/g, "“").replace(/&amp;/g, "&").trim();

for (const p of PAGES) {
  const html = read(p.f);
  const url = `https://nomadswipe.com/${p.f}`;
  const graph = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1])["@graph"];

  test(`${p.f}: lang, canonical, hreflang, Smart App Banner`, () => {
    assert.ok(html.includes(`<html lang="${p.lang}">`));
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
    assert.ok(html.includes(`hreflang="${p.lang}" href="${url}"`));
    assert.ok(html.includes(`app-argument=${url}`));
    assert.equal(graph.find((g) => g["@type"] === "Article").inLanguage, p.lang);
  });

  test(`${p.f}: FAQPage JSON-LD matches the visible questions and answers`, () => {
    const faq = graph.find((g) => g["@type"] === "FAQPage").mainEntity;
    const vis = [...html.matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)];
    assert.equal(vis.length, faq.length);
    faq.forEach((q, i) => {
      assert.equal(strip(vis[i][1]), q.name);
      assert.equal(strip(vis[i][2]), q.acceptedAnswer.text);
    });
  });

  test(`${p.f}: answer-first lead and sourced facts, no first-person build claims`, () => {
    assert.ok(html.indexOf('class="lead"') < html.indexOf("<h2>"));
    for (const s of p.facts) assert.ok(html.includes(s), s);
    assert.ok(!/I built|eu criei|nós criamos|lo creé|lo hicimos/i.test(html));
  });

  test(`${p.f}: CTA, QR svg, cta.js slug, sitemap and llms.txt`, () => {
    assert.ok(html.includes(`href="/go/app/inline/${p.slug}"`));
    assert.ok(html.includes(`data-slug="${p.slug}"`));
    assert.ok(fs.existsSync(path.join(root, `static/ns/qr/${p.slug}.svg`)));
    // type hold 2026-12-22 (SEARCH.md): held new page types ship noindex, out of sitemap and llms.txt
    assert.ok(!read("sitemap.xml").includes(`<loc>${url}</loc>`));
    assert.ok(!read("llms.txt").includes(url));
    assert.match(html, /<meta name="robots" content="noindex,follow"/);
    for (const a of ["static/icon-192.png", "static/og-nomadswipe.jpg"]) assert.ok(fs.existsSync(path.join(root, a)), a);
  });

  test(`${p.f}: local links resolve`, () => {
    for (const m of html.matchAll(/href="(\/[^"#?]*)"/g)) {
      const t = m[1];
      if (t === "/" || t.startsWith("/go/") || t.startsWith("/static/")) continue;
      assert.ok(fs.existsSync(path.join(root, t.endsWith("/") ? t + "index.html" : t)), t);
    }
  });
}

test("deck counts quoted on the pages match the published city markdown", () => {
  assert.match(read("cities/barcelona.md"), /of the 122 places/);
  assert.match(read("cities/lisbon.md"), /of the 287 places/);
});
