// Run: node --test tests/app-page-route.test.js
// The app's router only knows /discover, not /discover.html: with the extension it showed the sign-up screen instead of the deck.
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { read } = require("./tool-dom.js");

for (const page of ["discover", "swiper", "travel-diary"]) {
  test(`${page}.html drops its extension before the app loads, and keeps the city`, () => {
    const html = read(page + ".html"), first = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(html.indexOf(first[0]) < html.search(/<script[^>]* src=/), "runs before the bundle");
    const open = (path) => {
      const at = [];
      vm.runInNewContext(first[1], { location: new URL(path, "https://nomadswipe.com"), history: { replaceState: (s, t, to) => at.push(to) } });
      return at;
    };
    assert.deepEqual(open(`/${page}.html?city=rome#x`), [`/${page}?city=rome#x`]);
    assert.deepEqual(open(`/${page}?city=rome`), []);
  });
}

test("partner pages: every browser deck link is counted, opens an own page and names a city that has a deck (Bf67739)", () => {
  const TO = new RegExp(read("netlify/edge-functions/go.js").match(/const TO = \/(.+)\/;/)[1]);
  for (const page of ["for-hostels", "for-guides", "for-tourism-offices"]) {
    const html = read(page + ".html"), links = [...html.matchAll(/<a href="([^"]+)" data-link="([^"]+)">[^<]+<\/a> \((\d+) places\)/g)];
    assert.equal(links.length, 8, page);
    for (const [, href, link, places] of links) {
      const url = new URL(link), city = href.replace("/discover?city=", "");
      assert.equal(url.pathname, "/go/app/qr/deck-" + city);
      assert.match(url.searchParams.get("to"), TO);
      assert.equal(url.searchParams.get("to"), "/discover.html?city=" + city);
      assert.equal(JSON.parse(read(`static/ns/home/city/${city}.json`)).length, Number(places), city);
    }
    assert.ok(html.indexOf("qrcode-generator") > 0 && html.indexOf("qrcode-generator") < html.indexOf("/deck-links.js"), page);
  }
});
