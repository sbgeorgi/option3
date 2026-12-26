// Run: node --test tests/notice-ua.test.js
// The Open-in-Safari and Mac Safari notices use one nsNotice(ua) rule, copied into get.html and static/ns/cta.js between markers.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const block = (f) => {
  const m = /\/\* nsNotice:start \*\/([\s\S]*?)\/\* nsNotice:end \*\//.exec(fs.readFileSync(path.join(root, f), "utf8"));
  assert.ok(m, f + " has no nsNotice block");
  return m[1];
};
const src = block("get.html");
const nsNotice = new Function(src + "\nreturn nsNotice;")();

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const IOS_SAFARI = IOS + " Version/18.1 Safari/604.1";
const IOS_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1";
const MAC_SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const MAC_CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MAC_EDGE = MAC_CHROME + " Edg/131.0.0.0";
const ANDROID_CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

test("article cta.js carries the same nsNotice rule as get.html", () => {
  assert.equal(block("static/ns/cta.js"), src);
});

test("only iPhone browsers known to block the App Store link get the Open in Safari notice", () => {
  const tokens = ["FBAN/FBIOS;FBAV/450.0", "Instagram 300.0.0"];
  for (const t of tokens) assert.equal(nsNotice(IOS_SAFARI + " " + t), "inapp", t);
  for (const t of ["WhatsApp/24.1", "GSA/300.0.0", "Line/14.0", "Twitter for iPhone", "LinkedInApp"]) assert.equal(nsNotice(IOS_SAFARI + " " + t), "", t);
});

test("everyone else gets no iPhone notice", () => {
  for (const ua of [IOS_SAFARI, IOS_CHROME, MAC_SAFARI, MAC_CHROME, MAC_EDGE, ANDROID_CHROME, WINDOWS, ""]) {
    assert.notEqual(nsNotice(ua), "inapp", ua);
  }
});

test("macOS Safari alone gets the Add to Dock line", () => {
  assert.equal(nsNotice(MAC_SAFARI), "mac");
  assert.equal(nsNotice(MAC_SAFARI, 0), "mac");
  assert.equal(nsNotice(MAC_SAFARI, 5), "", "an iPad sends this user agent too");
  assert.equal(nsNotice(MAC_CHROME), "");
  assert.equal(nsNotice(MAC_EDGE), "");
  assert.equal(nsNotice(IOS_SAFARI), "");
});
