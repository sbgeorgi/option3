// B074254: a printed tool page names its own address; on screen the line is hidden.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

for (const f of ["itinerary-template.html", "packing-list.html", "pt/lista-de-mala.html", "jet-lag.html", "country-card.html"]) {
  test(f + " prints its address", () => {
    const h = read(f);
    assert.ok(h.includes('<p class="ns-printurl">nomadswipe.com/' + f + "</p>"));
    assert.ok(h.includes(".ns-printurl{display:none}@media print{.ns-printurl{display:block}}"));
  });
}

test("the template's line sits inside the sheet, the only part it prints", () => {
  assert.match(read("itinerary-template.html"), /<article class="sheet"(?:(?!<\/article>)[\s\S])*class="ns-printurl"/);
});

test("the KML document carries the map page's address", () => {
  const { buildKml } = require("../static/itinerary-map.js");
  assert.ok(buildKml([], "Trip").includes("</name><description>https://nomadswipe.com/itinerary-to-map.html</description>"));
});
