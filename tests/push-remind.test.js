// Run: node --test tests/push-remind.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { isAndroidChrome, shouldShow, shouldOfferFile, fridayIcs } = require("../static/push-remind.js");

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

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
test("calendar file: iPhone browsers and computers, never Android, in-app browsers or pages with their own export (B9110ce)", () => {
  for (const ua of [IPHONE, IPHONE.replace("Version/17.0", "CriOS/131.0"), DESKTOP]) assert.equal(shouldOfferFile(ua, "/currency.html"), true, ua);
  for (const ua of [CHROME, CHROME + " SamsungBrowser/25.0", IPHONE.replace(" Safari/604.1", ""), IPHONE + " Instagram 300.0", IPHONE + " Snapchat/13.0", ""]) assert.equal(shouldOfferFile(ua, "/currency"), false, ua);
  for (const p of ["/holidays", "/holidays.html", "/jet-lag", "/jet-lag.html"]) assert.equal(shouldOfferFile(DESKTOP, p), false, p);
});

test("calendar file: next Friday 17:00, a week later on a Friday, across a year end, lines within 75 bytes", () => {
  const url = "https://nomadswipe.com/go/app/result/which-city-fits-you", at = (y, m, d) => fridayIcs(url, new Date(y, m, d, 12)).match(/DTSTART:(\S+)/)[1];
  assert.equal(at(2026, 11, 27), "20270101T170000"); // Sunday
  assert.equal(at(2026, 11, 24), "20261225T170000"); // Thursday
  assert.equal(at(2026, 11, 25), "20270101T170000"); // Friday
  const ics = fridayIcs(url, new Date());
  assert.ok(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75) && !/[^\r]\n/.test(ics));
  assert.ok(ics.replace(/\r\n /g, "").includes("\r\nURL:" + url + "\r\n"));
});

// Runs the page script: the button appears after a result and saves one file.
test("calendar file: the button on a desktop result saves the event with the app link", async () => {
  const mk = (tag) => ({ tag, kids: [], on: {}, setAttribute() {}, appendChild(k) { this.kids.push(k); }, addEventListener(k, f) { this.on[k] = f; }, click() { saved = this; }, remove() {} });
  let saved = null, blob = null;
  const root = { ...mk("div"), firstElementChild: {}, querySelector: () => null };
  const document = { currentScript: { getAttribute: (k) => (k === "data-target" ? "#result" : null) }, querySelector: () => root, createElement: mk, createTextNode: () => ({}), body: { appendChild() {} }, addEventListener() {} };
  new Function("document", "window", "navigator", "location", "URL", "MutationObserver", "setTimeout", fs.readFileSync(__dirname + "/../static/push-remind.js", "utf8"))(
    document, {}, { userAgent: DESKTOP }, { pathname: "/currency", origin: "https://nomadswipe.com" }, { createObjectURL: (b) => { blob = b; return "blob:x"; }, revokeObjectURL() {} }, class { observe() {} }, () => {});
  const btn = root.kids[0].kids[0];
  assert.equal(btn.textContent, "Remind me Friday (calendar file)");
  btn.on.click();
  assert.equal(saved.download, "nomadswipe-friday.ics");
  assert.match((await blob.text()).replace(/\r\n /g, ""), /URL:https:\/\/nomadswipe\.com\/go\/app\/result\/currency\r\n/);
});
