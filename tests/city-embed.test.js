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
      assert.equal(ref, "utm_source=" + (src || "embed") + "&utm_medium=referral&utm_content=embed-" + slug + "&nsdest=" + slug);
    }
  }
});
