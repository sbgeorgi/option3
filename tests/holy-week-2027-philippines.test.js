// Run: node --test tests/holy-week-2027-philippines.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const SLUG = "holy-week-2027-philippines";
const PAGE = `https://nomadswipe.com/${SLUG}.html`;
const html = read(`${SLUG}.html`);

test("head, dates, holiday status and official source", () => {
  assert.ok(html.includes(`<link rel="canonical" href="${PAGE}">`));
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
  assert.equal(JSON.parse(ld)["@graph"][0].inLanguage, "en");
  for (const s of ["Thursday 25 to Sunday 28 March 2027", "Additional special (non-working) day", "proc_1427_2026.html", "officialgazette.gov.ph"]) assert.ok(html.includes(s), s);
});

test("counted app link, sitemap, llms, inbound links, local links", () => {
  assert.ok(html.includes(`href="/go/app/inline/${SLUG}"`) && html.includes(`data-slug="${SLUG}"`));
  assert.ok(read("sitemap.xml").includes(`<loc>${PAGE}</loc>`));
  assert.ok(read("llms.txt").includes(PAGE));
  for (const f of ["es/semana-santa-2027.html", "data/long-weekends-2027.html", "data/long_weekends_2027.py"]) assert.ok(read(f).includes(`${SLUG}.html`), f);
  for (const [, p] of html.matchAll(/(?:href|src)="\/((?!go\/)[^"#?]+\.[a-z0-9]+)"/g)) assert.ok(fs.existsSync(path.join(__dirname, "..", p)), p);
});
