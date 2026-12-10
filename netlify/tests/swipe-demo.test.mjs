import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import handler from "../edge-functions/go.js";

const SRC = readFileSync(new URL("../../static/ns/cta-demo.js", import.meta.url), "utf8");
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";

test("demo deck: 7 places with photos, then the Play end card, no loop", () => {
  const slugs = [...SRC.matchAll(/^\s+\["([a-z0-9-]+)", "/gm)].map((m) => m[1]);
  assert.equal(slugs.length, 7);
  for (const s of slugs) assert.ok(existsSync(new URL(`../../static/ns/photos/${s}-600.webp`, import.meta.url)), s);
  assert.match(SRC, /P\.push\(END\)/);
  assert.match(SRC, /loop: false/);
  assert.match(SRC, /ns-demo__end[\s\S]*play-badge\.png/);
  assert.match(SRC, /ev\("demo_end"/);
});

test("end card falls back to a working /go/play link", async () => {
  const res = await handler(new Request("https://nomadswipe.com/go/play/demo/lisbon-2-day-itinerary", { headers: { "user-agent": ANDROID } }), { waitUntil() {} });
  assert.match(res.headers.get("location") || "", /play\.google\.com/);
});
