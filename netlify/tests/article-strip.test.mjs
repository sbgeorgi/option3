import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import handler from "../edge-functions/go.js";

const SLUGS = ["google-my-maps-alternatives", "is-sygic-better-than-google-maps", "wanderlog-alternatives"];
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";

for (const slug of SLUGS) {
  test(`${slug}: 3 read-only place cards + Play card sit between the 2nd and 3rd h2`, () => {
    const t = readFileSync(new URL(`../../alternatives/${slug}.html`, import.meta.url), "utf8");
    assert.equal(t.split("data-ns-strip").length - 1, 1);
    const at = t.indexOf("<!-- ns-strip:start -->");
    const h2 = [...t.matchAll(/<h2\b/g)].map((m) => m.index);
    assert.ok(at > h2[1] && at < h2[2]);
    const blk = t.slice(at, t.indexOf("<!-- ns-strip:end -->"));
    assert.equal((blk.match(/<li>/g) || []).length, 3);
    assert.ok(!/<button|<form/.test(blk));
    assert.ok(blk.includes(`href="/go/play/strip/${slug}"`) && blk.includes("play-badge.png"));
  });
}

test("strip Play link answers a 302 to Play with strip utm + referrer", async () => {
  const res = await handler(new Request("https://nomadswipe.com/go/play/strip/wanderlog-alternatives", { headers: { "user-agent": ANDROID } }), { waitUntil() {} });
  const loc = res.headers.get("location") || "";
  assert.match(loc, /play\.google\.com.*utm_medium=strip&utm_campaign=wanderlog-alternatives.*referrer=/);
});
