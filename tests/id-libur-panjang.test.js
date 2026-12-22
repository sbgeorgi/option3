// Run: node --test tests/id-libur-panjang.test.js
// B708011: id-ID "libur panjang 2027" page. The window table is recomputed here from the official SKB 3 Menteri dates (Setneg / Kemenko PMK, read 2026-12-19).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const F = "id/libur-panjang-2027.html";
const URL = "https://nomadswipe.com/id/libur-panjang-2027.html";
const SLUG = "id-libur-panjang-2027";
const html = read(F);

const LIBUR = ["2027-01-01", "2027-01-05", "2027-02-06", "2027-03-08", "2027-03-10", "2027-03-11", "2027-03-26", "2027-03-28", "2027-05-01", "2027-05-06", "2027-05-17", "2027-05-20", "2027-06-01", "2027-06-06", "2027-08-15", "2027-08-17", "2027-12-25", "2027-12-26"];
const CUTI = ["2027-02-05", "2027-03-09", "2027-03-12", "2027-03-15", "2027-03-25", "2027-05-18", "2027-05-19", "2027-12-24"];
const off = new Set([...LIBUR, ...CUTI]);
const iso = (d) => d.toISOString().slice(0, 10);
const add = (s, n) => iso(new Date(Date.parse(s + "T00:00:00Z") + n * 864e5));
const isOff = (s) => { const w = new Date(s + "T00:00:00Z").getUTCDay(); return w === 0 || w === 6 || off.has(s); };
const run = (s) => { let a = s, b = s; while (isOff(add(a, -1))) a = add(a, -1); while (isOff(add(b, 1))) b = add(b, 1); return [a, b]; };
const len = ([a, b]) => (Date.parse(b) - Date.parse(a)) / 864e5 + 1;

const rows = [...html.matchAll(/<tr data-from="([\d-]+)" data-to="([\d-]+)" data-leave="([\d-]*)">/g)].map((m) => ({ from: m[1], to: m[2], leave: m[3] }));

test("official SKB totals: 18 national holidays, 8 cuti bersama, and the page lists the same dates", () => {
  assert.equal(LIBUR.length, 18);
  assert.equal(CUTI.length, 8);
  const times = [...html.matchAll(/<th scope="row"><time datetime="([\d-]+)">/g)].map((m) => m[1]);
  assert.deepEqual(times, [...LIBUR, ...CUTI]);
});

test("window table equals every 3+ day run of weekends, holidays and cuti bersama", () => {
  const expected = new Set();
  for (let d = "2027-01-01"; d <= "2027-12-31"; d = add(d, 1)) if (isOff(d)) { const r = run(d); if (len(r) >= 3) expected.add(r.join(">")); }
  assert.equal(expected.size, 6);
  const free = rows.filter((r) => !r.leave).map((r) => `${r.from}>${r.to}`);
  assert.deepEqual(free.sort(), [...expected].sort());
});

test("bridge rows: one working day joins two off blocks, and the stated span is the merged run", () => {
  const expected = [];
  for (let d = "2027-01-01"; d <= "2027-12-31"; d = add(d, 1)) {
    if (isOff(d) || isOff(add(d, -1)) === false || isOff(add(d, 1)) === false) continue;
    const a = run(add(d, -1))[0], b = run(add(d, 1))[1];
    if (len([a, b]) >= 4) expected.push(`${d}|${a}>${b}`);
  }
  const got = rows.filter((r) => r.leave).map((r) => `${r.leave}|${r.from}>${r.to}`);
  assert.deepEqual(got, expected);
  assert.equal(got.length, 5);
});

test("head: lang, canonical, hreflang, Smart App Banner, Article inLanguage", () => {
  assert.ok(html.includes('<html lang="id-ID">'));
  assert.ok(html.includes(`<link rel="canonical" href="${URL}">`));
  assert.ok(html.includes(`hreflang="id-ID" href="${URL}"`));
  assert.ok(html.includes(`app-argument=${URL}`));
  const graph = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1])["@graph"];
  assert.equal(graph.find((g) => g["@type"] === "Article").inLanguage, "id-ID");
});

test("FAQPage JSON-LD matches the visible questions and answers", () => {
  const strip = (s) => s.replace(/<[^>]+>/g, "").trim();
  const faq = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1])["@graph"].find((g) => g["@type"] === "FAQPage").mainEntity;
  const vis = [...html.matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)];
  assert.equal(vis.length, faq.length);
  faq.forEach((q, i) => { assert.equal(strip(vis[i][1]), q.name); assert.equal(strip(vis[i][2]), q.acceptedAnswer.text); });
});

test("answer-first lead, official sources, CTA, QR, sitemap and llms.txt", () => {
  assert.ok(html.indexOf('class="lead"') < html.indexOf("<h2>"));
  for (const s of ["Nomor 1205 Tahun 2026", "setneg.go.id", "kemenkopmk.go.id", "19 Desember 2026", "6-15 Maret"]) assert.ok(html.includes(s), s);
  assert.ok(!/saya membuat|kami membuat/i.test(html));
  assert.ok(html.includes(`href="/go/app/inline/${SLUG}"`));
  assert.ok(html.includes(`data-slug="${SLUG}"`));
  assert.ok(fs.existsSync(path.join(root, `static/ns/qr/${SLUG}.svg`)));
  // type hold 2026-12-22 (SEARCH.md): held new page types ship noindex, out of sitemap and llms.txt
  assert.ok(!read("sitemap.xml").includes(`<loc>${URL}</loc>`));
  assert.match(html, /<meta name="robots" content="noindex,follow"/);
  assert.ok(!read("llms.txt").includes(URL));
});
