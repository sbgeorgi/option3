// Run: node --test tests/embed-city.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { findCity, cardHtml } = require("../embed/city.js");
const r = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const cities = JSON.parse(r("data/host-card-places.json")).cities;

test("card renders 5 places, a tagged Play link and the credit for 3 cities", () => {
  for (const slug of ["lisbon", "new-york-city", "mexico-city"]) {
    const name = findCity(cities, slug);
    assert.ok(name, slug);
    const h = cardHtml(slug, name, cities[name]);
    assert.equal((h.match(/<li>/g) || []).length, 5, slug);
    assert.ok(h.includes("<h1>Top 5 places in " + name), slug);
    assert.ok(h.includes("id=com.gchertkov.SwipeNomad&amp;utm_source=embed&amp;utm_medium=referral&amp;utm_content=embed-" + slug), slug);
    assert.ok(h.includes(">Get the app</a>") && h.includes('href="https://nomadswipe.com/?utm_source=embed'), slug);
  }
});

test("place names are escaped; unknown city gets the plain message", () => {
  assert.ok(cardHtml("x", "X", ["<b>&", "2", "3", "4", "5", "6"]).includes("&lt;b&gt;&amp;"));
  const h = cardHtml("zzz", findCity(cities, "zzz"), []);
  assert.ok(h.includes("not in the card list") && !h.includes("<li>"));
});

test("embed pages are noindex, framing allowed, docs snippet points at the card", () => {
  for (const f of ["embed/city.html", "embed/index.html", "embed/test.html"]) assert.match(r(f), /<meta name="robots" content="noindex/);
  assert.match(r("embed/index.html"), /src="https:\/\/nomadswipe\.com\/embed\/city\.html\?city=lisbon"/);
  assert.match(r("netlify.toml"), /for = "\/embed\/\*"[\s\S]*frame-ancestors \*[\s\S]*X-Robots-Tag = "noindex"/);
  assert.ok(!r("sitemap.xml").includes("/embed/"));
});

test("each place name links to Google Maps with name and city, URL-encoded", () => {
  const h = cardHtml("x", "São Paulo", ['A&B "C" #1', "2", "3", "4", "5", "6"]);
  assert.equal((h.match(/<a href="https:\/\/www\.google\.com\/maps\/search\/\?api=1&amp;query=[^"]+" target="_blank" rel="noopener">/g) || []).length, 5);
  assert.ok(h.includes("query=A%26B%20%22C%22%20%231%2C%20S%C3%A3o%20Paulo\""));
  assert.ok(h.includes(">A&amp;B &quot;C&quot; #1</a></li>"));
});

test("Get the app: computers go to the counted QR link, iPhones to the App Store, Android keeps Play (Bb8fd99)", () => {
  const vm = require("node:vm");
  const run = (ua) => {
    const get = { href: "play" }, root = { navigator: { userAgent: ua }, document: { getElementById: () => null } };
    vm.runInNewContext(r("embed/city.js"), { window: root });
    root.CityCard.forDevice({ querySelector: () => get }, "lisbon", "trip-card");
    return get.href;
  };
  assert.equal(run("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "/go/app/embed/lisbon?d=lisbon&utm_source=trip-card&utm_medium=referral&utm_content=embed-lisbon");
  assert.equal(run("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)"), "https://apps.apple.com/app/id6825559595");
  assert.equal(run("Mozilla/5.0 (Linux; Android 16; Pixel 9)"), "play");
  assert.equal(run("Mozilla/5.0 (X11; CrOS x86_64 16000.0.0)"), "play");
  assert.match(r("trip-card/index.html"), /document\.title="Top 5 places in "\+n/);
});
