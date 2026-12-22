// Run: node --test tests/carnaval-2027.test.js
// pt-BR Carnaval 2027 page: date arithmetic, head tags, Play link tag, sitemap and llms entries, local assets.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const html = read("pt/carnaval-2027.html");
const PAGE = "https://nomadswipe.com/pt/carnaval-2027.html";

// Anonymous Gregorian Easter (Meeus/Jones/Butcher).
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, mo - 1, da));
}

test("Easter 2027 is 28 March, Carnaval Tuesday is 9 February (47 days before)", () => {
  const e = easter(2027);
  assert.equal(e.toISOString().slice(0, 10), "2027-03-28");
  assert.equal(new Date(e - 47 * 864e5).toISOString().slice(0, 10), "2027-02-09");
});

test("head: pt-BR, canonical, hreflang, JSON-LD parses", () => {
  assert.match(html, /<html lang="pt-BR">/);
  assert.ok(html.includes(`<link rel="canonical" href="${PAGE}">`));
  assert.ok(html.includes(`hreflang="pt-BR" href="${PAGE}"`));
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
  assert.equal(JSON.parse(ld)["@graph"][0].inLanguage, "pt-BR");
});

test("page states the dates and does not call ponto facultativo a federal holiday", () => {
  for (const s of ["28 de março", "terça-feira, 9 de fevereiro", "Carnaval não é feriado nacional", "Ponto facultativo não é feriado"]) assert.ok(html.includes(s), s);
  assert.ok(!/I built|eu criei|nós criamos/i.test(html));
});

test("Play link carries utm_content=carnaval-2027 in query and referrer", () => {
  const m = html.match(/href="(https:\/\/play\.google\.com[^"]+)"/);
  const u = new URL(m[1].replace(/&amp;/g, "&"));
  assert.equal(u.searchParams.get("utm_content"), "carnaval-2027");
  assert.match(decodeURIComponent(u.searchParams.get("referrer")), /utm_content=carnaval-2027/);
});

test("sitemap and llms.txt list the page; local assets exist", () => {
  assert.ok(read("sitemap.xml").includes(`<loc>${PAGE}</loc>`));
  assert.ok(read("llms.txt").includes(PAGE));
  for (const a of ["static/ns/play-badge.png", "static/icon-192.png", "static/og-nomadswipe.jpg"]) assert.ok(fs.existsSync(path.join(root, a)), a);
});

test("title leads with the date and fits a search result (Bf04e46)", () => {
  const title = html.match(/<title>([^<]*)<\/title>/)[1];
  assert.ok(title.length <= 60, `title is ${title.length} chars`);
  assert.match(title, /^Carnaval 2027: 9 de fevereiro/);
  const desc = html.match(/<meta name="description" content="([^"]*)"/)[1];
  assert.ok(desc.length <= 160 && /Quarta-feira de Cinzas, 10 de fevereiro/.test(desc) && /Não é feriado nacional/.test(desc));
});
