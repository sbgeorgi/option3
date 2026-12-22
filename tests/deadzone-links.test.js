const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

// [source page, target page] pairs added for position 11-20 pages (Bfb86b3), all in /alternatives/.
const added = [
  ["how-to-use-wanderlog", "lonely-planet-alternatives"],
  ["atlas-obscura-alternatives", "lonely-planet-alternatives"],
  ["tripadvisor-alternatives", "tripcase-alternatives"],
  ["how-to-export-tripit-data", "tripcase-alternatives"],
  ["best-app-to-keep-track-of-places-visited", "best-gps-app-to-save-locations"],
  ["google-my-maps-alternatives", "best-gps-app-to-save-locations"],
  ["how-to-add-places-on-wanderlog", "best-gps-app-to-save-locations"],
  ["wanderlog-alternatives", "hopper-alternatives"],
  ["is-sygic-better-than-google-maps", "hopper-alternatives"],
  ["how-to-use-mindtrip", "is-viator-reliable"],
  ["how-to-use-mindtrip", "which-is-better-viator-or-get-your-guide"],
  ["mindtrip-alternatives", "is-viator-reliable"],
  ["mindtrip-alternatives", "which-is-better-viator-or-get-your-guide"],
  ["tripit-alternatives", "visited-alternatives"],
  ["mindtrip-alternatives", "visited-alternatives"],
  ["tripit-alternatives", "komoot-alternatives"],
  ["google-my-maps-alternatives", "komoot-alternatives"],
  ["tripit-alternatives", "tutorial-sygic-gps-navigation"],
];
const dir = path.join(__dirname, "..", "alternatives");

test("each added dead-zone link is in its source page and resolves to an existing file", () => {
  for (const [src, tgt] of added) {
    const html = fs.readFileSync(path.join(dir, src + ".html"), "utf8");
    assert.ok(html.includes(`href="${tgt}.html"`), `${src} lacks link to ${tgt}`);
    assert.ok(fs.existsSync(path.join(dir, tgt + ".html")), `${tgt}.html missing`);
  }
});

test("every relative .html link in the edited sources resolves", () => {
  for (const src of new Set(added.map((a) => a[0]))) {
    const html = fs.readFileSync(path.join(dir, src + ".html"), "utf8");
    for (const m of html.matchAll(/href="([a-z0-9-]+\.html)"/g)) {
      assert.ok(fs.existsSync(path.join(dir, m[1])), `${src} -> ${m[1]} missing`);
    }
  }
});
