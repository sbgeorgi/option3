// Run: node --test tests/go-ios-ct.test.js
// Baf9419: iPhone store redirects carry an App Store campaign token ct=<placement>-<slug>; Android/Play unchanged.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";
const run = async (p, ua) => {
  const { default: go } = await import(pathToFileURL(path.join(__dirname, "..", "netlify/edge-functions/go.js")).href);
  const r = await go(new Request("https://nomadswipe.com" + p, { headers: { "user-agent": ua } }), { waitUntil() {} });
  assert.equal(r.status, 302);
  return r.headers.get("location");
};
const AS = "https://apps.apple.com/app/id6825559595?ct=";

test("/go/app on iPhone gets ct=placement-slug", async () => {
  assert.equal(await run("/go/app/top/best-travel-app", IOS), AS + "top-best-travel-app");
});
test("/go/ios/early/x gets ct", async () => assert.equal(await run("/go/ios/early/x", IOS), AS + "early-x"));
test("bad or bare path still gets a valid short ct", async () => {
  assert.equal(await run("/go/app", IOS), AS + "go-unknown");
  const l = await run("/go/app/top/" + "a".repeat(80), IOS);
  assert.ok(l.startsWith(AS) && l.slice(AS.length).length <= 40);
});
test("Windows and Linux readers of an App Store link get the QR page; its own badge and Macs keep the App Store (B939ae2)", async () => {
  const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36";
  const LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36";
  const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
  for (const ua of [WIN, LINUX]) {
    assert.equal(await run("/go/ios/early/x", ua), "/get?s=x");
    assert.equal(await run("/go/ios/get/get", ua), AS + "get-get");
    assert.equal(await run("/go/ios/early/get", ua), AS + "early-get"); // badges inside the pt and es get pages
    assert.equal(await run("/go/ios", ua), AS + "go-unknown");
  }
  assert.equal(await run("/go/ios/early/x", MAC), AS + "early-x");
});
test("Android Play routing unchanged", async () => {
  const l = await run("/go/app/top/foo", ANDROID);
  assert.ok(l.startsWith("https://play.google.com/") && l.includes("utm_medium=top&utm_campaign=foo"));
});
