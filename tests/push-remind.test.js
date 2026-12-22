// Run: node --test tests/push-remind.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { isAndroidChrome, shouldShow } = require("../static/push-remind.js");

const CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const ALL = { ua: CHROME, hasPush: true, hasSW: true, hasNotification: true, key: "BKEY" };

test("shown only for Android Chrome with all three APIs and a real key", () => {
  assert.equal(shouldShow(ALL), true);
  assert.equal(shouldShow({ ...ALL, hasPush: false }), false);
  assert.equal(shouldShow({ ...ALL, hasSW: false }), false);
  assert.equal(shouldShow({ ...ALL, hasNotification: false }), false);
  assert.equal(shouldShow({ ...ALL, key: "REPLACE_WITH_VAPID_PUBLIC_KEY" }), false); // placeholder = inert
  assert.equal(shouldShow({ ...ALL, key: "" }), false);
});

test("UA gate: Chrome on Android yes; iPhone, desktop, WebView, Samsung, Edge, Firefox, Opera no", () => {
  assert.equal(isAndroidChrome(CHROME), true);
  const no = [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    CHROME.replace("Linux; Android 14; Pixel 8", "Linux; Android 14; Pixel 8; wv"),
    CHROME + " SamsungBrowser/25.0",
    CHROME.replace("Chrome/131.0.0.0", "SamsungBrowser/25.0 Chrome/131.0.0.0"),
    CHROME + " EdgA/131.0",
    CHROME + " OPR/80.0",
    "Mozilla/5.0 (Android 14; Mobile; rv:132.0) Gecko/132.0 Firefox/132.0",
    ""
  ];
  for (const ua of no) assert.equal(isAndroidChrome(ua), false, ua);
});

test("the script is on the quiz, holidays and the four result tools", () => {
  const pages = { "holidays.html": "#result", "jet-lag.html": "#result", "currency.html": "#result", "day-count.html": "#result",
    "packing-list.html": "#result", "alternatives/which-city-fits-you.html": "#quiz" };
  for (const [f, t] of Object.entries(pages)) {
    const html = fs.readFileSync(__dirname + "/../" + f, "utf8");
    assert.ok(html.includes(`<script defer src="/static/push-remind.js" data-target="${t}"`), f);
    if (t === "#result") assert.ok(/data-target="#result" data-when='[^']+'>/.test(html), f + " waits for a real result");
    assert.ok(html.includes(`id="${t.slice(1)}"`), f + " has the target container");
  }
});
