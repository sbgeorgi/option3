// Retired /alternatives/ pages must land on a live topical page in one hop (Bbb8a88).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const HUB = "/alternatives/";
// Retired slugs with no page in the tree about that city or app. Shrink this list, never grow it.
const NO_FIT = [
  "albuquerque-2-day-itinerary", "best-travel-app-for-germany", "bruges-2-day-itinerary", "brussels-2-day-itinerary", "ghent-2-day-itinerary",
  "graz-2-day-itinerary", "minneapolis-2-day-itinerary", "moab-2-day-itinerary", "mobile-alabama-2-day-itinerary",
  "roatan-3-day-itinerary", "sedona-2-day-itinerary", "sofia-2-day-itinerary", "tallahassee-2-day-itinerary",
  "tirana-2-day-itinerary", "tripscout-app-not-working", "vienna-2-day-itinerary", "yerevan-2-day-itinerary",
];

const rules = fs.readFileSync(path.join(root, "_redirects"), "utf8").split(/\r?\n/)
  .filter((l) => l.startsWith("/")).map((l) => l.trim().split(/\s+/));
const first = new Map(); // Netlify takes the first match
for (const [from, ...rest] of rules) if (!first.has(from)) first.set(from, rest);
// A page's own extensionless form (x -> x.html) is not a retirement: that page may be noindex.
const retired = [...first].filter(([from, [to, status]]) => from.startsWith(HUB) && /^30/.test(status) && to !== from + ".html");

test("every /alternatives/ redirect ends on an indexable page in one hop", () => {
  assert.ok(retired.length > 100);
  for (const [from, [to]] of retired) {
    const [url, hash] = to.split("#");
    if (url === HUB) continue;
    const rule = first.get(url);
    assert.ok(!rule || rule[1].startsWith("200"), `${from}: ${url} is itself redirected`);
    const file = path.join(root, (rule ? rule[0] : url).replace(/\/$/, "/index.html"));
    assert.ok(fs.existsSync(file), `${from}: ${url} has no file`);
    const html = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(html, /<meta[^>]+name="robots"[^>]+noindex/, `${from}: ${url} is noindex`);
    if (hash) assert.ok(html.includes(`id="${hash}"`), `${from}: no #${hash} on ${url}`);
  }
});

test("only the slugs with no fitting page go to the general hub, in both forms", () => {
  const hub = retired.filter(([, [to]]) => to === HUB).map(([from]) => from);
  for (const from of hub) assert.ok(NO_FIT.includes(from.slice(HUB.length).replace(/\.html$/, "")), from);
  for (const [from, [to]] of retired) {
    const twin = from.endsWith(".html") ? from.slice(0, -5) : from + ".html";
    if (first.has(twin)) assert.strictEqual(first.get(twin)[0], to, `${from} and ${twin} differ`);
  }
});
