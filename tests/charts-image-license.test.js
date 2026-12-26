// Run: node --test tests/charts-image-license.test.js
// /data/charts/ must carry one licensable ImageObject per chart SVG (Google Images "Licensable" badge + credit).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "data", "charts");
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const images = ld["@graph"].filter((n) => n["@type"] === "ImageObject");

test("one ImageObject per chart SVG, with license, credit and license page", () => {
  const svgs = fs.readdirSync(dir).filter((f) => f.endsWith(".svg")).sort();
  assert.equal(svgs.length, 6);
  assert.deepEqual(images.map((i) => i.contentUrl.split("/").pop()).sort(), svgs);
  for (const i of images) {
    assert.equal(i.license, "https://creativecommons.org/licenses/by/4.0/");
    assert.equal(i.creditText, "NomadSwipe");
    assert.equal(i.creator.name, "NomadSwipe");
    assert.equal(i.acquireLicensePage, "https://nomadswipe.com/data/charts/");
  }
  assert.equal((html.match(/ImageObject/g) || []).length, 6);
});

test('every chart has a 1200 px PNG next to its SVG, linked for download (B63dd36)', () => {
  for (const svg of fs.readdirSync(dir).filter((f) => f.endsWith('.svg'))) {
    const png = svg.replace('.svg', '.png'), b = fs.readFileSync(path.join(dir, png));
    const [, w, h] = fs.readFileSync(path.join(dir, svg), 'utf8').match(/width="(\d+)" height="(\d+)"/).map(Number);
    assert.equal(b.readUInt32BE(16), 1200, png);
    assert.ok(Math.abs(b.readUInt32BE(20) - (h * 1200) / w) <= 1, png);
    assert.ok(html.includes(`href="/data/charts/${png}" download`), png);
  }
});
