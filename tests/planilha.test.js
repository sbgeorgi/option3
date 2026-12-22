// Run: node --test tests/planilha.test.js
// Be32293: pt-BR "planilha de roteiro de viagem" page: head, FAQ JSON-LD equals the visible FAQ, CSV downloads, honest no-CSV-import wording, Play utm, QR, sitemap, llms.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const F = "pt/planilha-roteiro-de-viagem.html";
const SLUG = "pt-planilha-roteiro-de-viagem";
const URL = `https://nomadswipe.com/${F}`;
const html = read(F);
const graph = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1])["@graph"];
const strip = (s) => s.replace(/<[^>]+>/g, "").replace(/&rsquo;/g, "’").replace(/&amp;/g, "&").trim();

test("head: lang, canonical, hreflang, Smart App Banner, Article language", () => {
  assert.ok(html.includes('<html lang="pt-BR">'));
  assert.ok(html.includes(`<link rel="canonical" href="${URL}">`));
  assert.ok(html.includes(`hreflang="pt-BR" href="${URL}"`));
  assert.ok(html.includes(`app-argument=${URL}`));
  assert.equal(graph.find((g) => g["@type"] === "Article").inLanguage, "pt-BR");
});

test("FAQPage JSON-LD matches the visible questions and answers", () => {
  const faq = graph.find((g) => g["@type"] === "FAQPage").mainEntity;
  const vis = [...html.matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)];
  assert.equal(vis.length, faq.length);
  faq.forEach((q, i) => {
    assert.equal(strip(vis[i][1]), q.name);
    assert.equal(strip(vis[i][2]), q.acceptedAnswer.text);
  });
});

test("CSV downloads: both files exist, share the 4 columns and rows, Excel one uses semicolons", () => {
  const parse = (f, sep) => read(f).replace(/^﻿/, "").trim().split(/\r?\n/).map((l) => l.split(sep));
  const a = parse("pt/data/planilha-roteiro-de-viagem.csv", /,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  const b = parse("pt/data/planilha-roteiro-de-viagem-excel.csv", ";");
  assert.deepEqual(a[0], ["dia", "lugar", "horário", "custo (R$)"]);
  assert.deepEqual(b[0], a[0]);
  assert.equal(a.length, b.length);
  a.forEach((r) => assert.equal(r.length, 4));
  assert.ok(html.includes('href="/pt/data/planilha-roteiro-de-viagem.csv" download'));
  assert.ok(html.includes('href="/pt/data/planilha-roteiro-de-viagem-excel.csv" download'));
});

test("honest about CSV import: says the app does not import CSV, never claims it does", () => {
  assert.ok(html.includes("não importa CSV"));
  assert.ok(!/(importe|importar|importa)[^.<]{0,40}(planilha|CSV)[^.<]{0,40}(no|para o) NomadSwipe/i.test(html.replace(/não importa/gi, "")));
  assert.ok(!/I built|eu criei|nós criamos/i.test(html));
});

test("Play CTA carries utm_source=planilha, QR svg, cta.js slug, sitemap and llms.txt", () => {
  assert.ok(html.includes("utm_source=planilha&amp;utm_medium=page&amp;utm_campaign=planilha-roteiro-de-viagem"));
  assert.ok(html.includes("referrer=utm_source%3Dplanilha"));
  assert.ok(html.includes(`data-slug="${SLUG}"`));
  assert.ok(fs.existsSync(path.join(root, `static/ns/qr/${SLUG}.svg`)));
  // type hold 2026-12-22 (SEARCH.md): held new page types ship noindex, out of sitemap and llms.txt
  assert.match(html, /<meta name="robots" content="noindex,follow"/);
  assert.ok(!read("sitemap.xml").includes(`<loc>${URL}</loc>`));
  assert.ok(!read("llms.txt").includes(URL));
  assert.ok(html.indexOf('class="lead"') < html.indexOf("<h2>"));
});
