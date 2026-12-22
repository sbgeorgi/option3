// Run: node --test tests/sticky-bar.test.js
// The bottom install bar shows the App Store to iPhones outside Safari (Safari has Apple's Smart App Banner).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = fs.readFileSync(path.join(__dirname, "..", "static/ns/cta.js"), "utf8");
const nsIosBar = new Function(/\/\* nsIosBar:start \*\/([\s\S]*?)\/\* nsIosBar:end \*\//.exec(src)[1] + "\nreturn nsIosBar;")();

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ";

test("iPhone Chrome, Firefox and in-app browsers get the App Store bar", () => {
  for (const tail of ["CriOS/131.0 Mobile/15E148 Safari/604.1", "FxiOS/133.0 Mobile/15E148 Safari/605.1.15", "Mobile/15E148 Instagram 350.0",
    "Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]", "Mobile/15E148 musical_ly_37.0 BytedanceWebview/d8a21c6"]) assert.equal(nsIosBar(IOS + tail), true, tail);
});

test("iPhone Safari, Android and computers do not", () => {
  assert.equal(nsIosBar(IOS + "Version/18.1 Mobile/15E148 Safari/604.1"), false);
  assert.equal(nsIosBar("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36"), false);
  assert.equal(nsIosBar("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36"), false);
});
