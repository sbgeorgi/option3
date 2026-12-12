import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const SLUGS = ["5-days-in-nyc", "budapest-3-day", "lisbon-2-day", "abu-dhabi-2-day", "buenos-aires-2-day"].map((s) => s + "-itinerary");

for (const slug of SLUGS) {
  test(`${slug}: one mid Play card between the 2nd and 3rd h2`, () => {
    const t = readFileSync(new URL(`../../alternatives/${slug}.html`, import.meta.url), "utf8");
    assert.equal(t.split("data-ns-midcard").length - 1, 1);
    const at = t.indexOf("<!-- ns-midcard:start -->");
    const h2 = [...t.matchAll(/<h2\b/g)].map((m) => m.index);
    assert.ok(at > h2[1] && at < h2[2]);
    const blk = t.slice(at, t.indexOf("<!-- ns-midcard:end -->"));
    assert.ok(blk.includes(`href="/go/play/mid/${slug}"`) && blk.includes("app-place-detail.jpg"));
    assert.ok(!/\bI\b|\bmy\b|\bwe\b/i.test(blk.replace(/<style>.*?<\/style>/s, "")));
  });
}
