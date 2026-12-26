// Run: node tests/city-embed.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { slugify, playUrl, cardHtml } = require("../embed/city.js");
const NSDest = require("../static/ns/dest.js");
const cities = require("../data/host-card-places.json").cities;

test("Get the app carries the card's city in the Play referrer and keeps the tags", () => {
  for (const name of Object.keys(cities)) {
    const slug = slugify(name);
    assert.equal(NSDest.slug(name), slug, name + ": the app must know this slug");
    for (const src of [undefined, "trip-card"]) {
      const href = cardHtml(slug, name, cities[name], src).match(/class="get" href="([^"]+)"/)[1].replace(/&amp;/g, "&");
      assert.equal(href, playUrl(slug, src));
      const ref = new URL(href).searchParams.get("referrer");
      assert.equal(ref, "utm_source=" + (src || "embed") + "&utm_medium=referral&utm_content=embed-" + slug + "&nsdest=" + (slug === "bali" ? "denpasar" : slug));
    }
  }
});

test("the framed page tags its links with ?src= from the snippet", async () => {
  const code = require("node:fs").readFileSync(require("node:path").join(__dirname, "../embed/city.js"), "utf8");
  const render = async (search) => {
    const box = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
    const window = { location: { search }, navigator: { userAgent: "" }, document: { getElementById: () => box }, fetch: async () => ({ ok: true, json: async () => ({ cities }) }) };
    require("node:vm").runInNewContext(code, { window, URLSearchParams, navigator: window.navigator, document: window.document });
    await new Promise((r) => setTimeout(r, 0));
    return decodeURIComponent(box.innerHTML);
  };
  assert.match(await render("?city=lisbon&src=hostel"), /utm_source=hostel&/);
  assert.match(await render("?city=lisbon"), /utm_source=embed&/);
  assert.match(await render('?city=lisbon&src="><b>'), /utm_source=embed&/);
});
