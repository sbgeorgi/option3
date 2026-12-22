// Run: node --test tests/for-buyers.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { buyers } = require("../data/for-buyers.json");
const { build } = require("../tools/build-for-buyers.js");
const rd = (f) => fs.readFileSync(__dirname + "/../" + f, "utf8");

for (const b of buyers) {
  test(b.slug + ": page and script match the generator, link is counted with the buyer src", { skip: ["for-guides", "for-colivings"].includes(b.slug) && "page held until 2027-01-09" }, () => {
    const [h, j] = build(b, rd("for-travel-agents.html"), rd("for-travel-agents.js"));
    assert.equal(rd(b.slug + ".html"), h);
    assert.equal(rd(b.slug + ".js"), j);
    assert.match(b.place, /^[a-z0-9]{2,12}$/); // go.js PLACE
    const { agentLink, BASE } = require("../" + b.slug + ".js");
    assert.equal(BASE, "https://nomadswipe.com/go/app/" + b.place + "/");
    const u = new URL(agentLink("Lisbon", ""));
    assert.equal(u.searchParams.get("src"), b.src);
    assert.equal(u.searchParams.get("utm_source"), b.src);
    assert.ok(!/travel-agent|advisor|—/.test(h.replace(/for-travel-agents\.html">Links for travel advisors/, "")), "advisor text leaked or em dash");
    assert.ok(h.includes('/static/ns/qr/' + b.slug + '.svg') && fs.existsSync(__dirname + "/../static/ns/qr/" + b.slug + ".svg"));
    assert.ok(h.includes('data-slug="' + b.slug + '"') && h.includes("/go/play/early/" + b.slug));
    const d = JSON.parse(rd("data/host-card-places.json"));
    for (const c of Object.keys(d.cities)) assert.ok(h.includes(agentLink(c, "").replace(/&/g, "&amp;")), c);
  });
}
