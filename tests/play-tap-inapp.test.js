// Run: node --test tests/play-tap-inapp.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SRC = fs.readFileSync(path.join(__dirname, "../static/ns/cta.js"), "utf8");
const PLAY_ID = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad";

// Runs the real cta.js in a vm with a minimal DOM stub. Returns the exposed nsInApp, a click() that
// feeds the captured document click handler an anchor with the given href, and the gtag events sent.
function loadCta(ua, search = "", opened) {
  const events = [];
  const listeners = {};
  const doc = {
    currentScript: { getAttribute: () => "which-city-fits-you" },
    documentElement: { classList: { add() {}, contains: () => false } },
    head: { appendChild() {} },
    body: { appendChild() {}, insertBefore() {}, style: {} },
    referrer: "",
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {} }),
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const sandbox = {
    document: doc,
    navigator: { userAgent: ua, platform: "Linux", maxTouchPoints: 0 },
    location: { search },
    matchMedia: () => ({ matches: false }),
    sessionStorage: { getItem: () => null, setItem() {} },
    gtag: (cmd, name, params) => { if (cmd === "event") events.push({ name, params }); },
  };
  if (opened) sandbox.performance = { getEntriesByType: () => [{ name: opened }] };
  sandbox.window = sandbox;
  vm.runInNewContext(SRC, sandbox);
  const click = (href) => {
    listeners.click({
      target: { closest: (sel) => (sel.includes("play.google.com") ? { getAttribute: (k) => (k === "href" ? href : null), setAttribute: (k, v) => { href = v; } } : null) },
    });
    return href;
  };
  return { nsInApp: sandbox.nsInApp, click, events };
}

const UA = {
  desktop: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
  pinterest: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Pinterest/iOS",
  youtubeIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 com.google.ios.youtube/19.0",
  youtubeAndroid: "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120 Mobile Safari/537.36 YouTube/19.0",
  reddit: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Reddit/2024.40",
  facebookFban: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/450.0.0.0;]",
  facebookIab: "Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/400.0;]",
  instagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0.0.1 (iPhone15,2)",
  tiktokMusical: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_30.0.0 JsSdk/2.0",
  tiktokBytedance: "Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 BytedanceWebview/d8a21c6",
  linkedin: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 LinkedInApp",
  x: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone",
  otherWebview: "Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36",
};

test("inAppBrowser maps each in-app user agent to its label", () => {
  const { nsInApp } = loadCta(UA.desktop);
  assert.equal(typeof nsInApp, "function");
  assert.equal(nsInApp(UA.pinterest), "pinterest");
  assert.equal(nsInApp(UA.youtubeIos), "youtube");
  assert.equal(nsInApp(UA.youtubeAndroid), "youtube");
  assert.equal(nsInApp(UA.reddit), "reddit");
  assert.equal(nsInApp(UA.facebookFban), "facebook");
  assert.equal(nsInApp(UA.facebookIab), "facebook");
  assert.equal(nsInApp(UA.instagram), "instagram");
  assert.equal(nsInApp(UA.tiktokMusical), "tiktok");
  assert.equal(nsInApp(UA.tiktokBytedance), "tiktok");
  assert.equal(nsInApp(UA.linkedin), "linkedin");
  assert.equal(nsInApp(UA.x), "x");
  assert.equal(nsInApp(UA.otherWebview), "other");
  assert.equal(nsInApp(UA.desktop), "none");
  assert.equal(nsInApp(""), "none");
  assert.equal(nsInApp(undefined), "none");
});

test("play_click on a /go/play/ link carries inapp from the page user agent", () => {
  const { click, events } = loadCta(UA.instagram);
  click("/go/play/inline/which-city-fits-you");
  assert.equal(events.length, 1);
  assert.equal(events[0].name, "play_click");
  assert.equal(events[0].params.inapp, "instagram");
  assert.equal(events[0].params.placement, "inline");
});

test("play_click on a direct Play link carries inapp, and none outside in-app browsers", () => {
  const pin = loadCta(UA.pinterest);
  pin.click(PLAY_ID + "&utm_medium=landing&utm_campaign=ai");
  assert.equal(pin.events[0].name, "play_click");
  assert.equal(pin.events[0].params.inapp, "pinterest");
  assert.equal(pin.events[0].params.placement, "landing");

  const desk = loadCta(UA.desktop);
  desk.click("https://play.google.com/store/apps/details?id=com.example.other");
  assert.equal(desk.events[0].params.inapp, "none");
  assert.equal(desk.events[0].params.placement, "competitor");
});

test("a store tap on a shared tool result carries utm_source=share, keeping ?d= (B8dc041)", () => {
  const shared = loadCta(UA.desktop, "?from=US&utm_source=share_sheet");
  assert.equal(shared.click("/go/app/inline/tourist-tax"), "/go/app/inline/tourist-tax?utm_source=share&utm_medium=tool");
  assert.equal(shared.click("/go/app/inline/tourist-tax?d=lisbon"), "/go/app/inline/tourist-tax?d=lisbon&utm_source=share&utm_medium=tool");
  assert.equal(shared.click("/go/app/inline/tourist-tax?d=lisbon&utm_source=share&utm_medium=tool"), "/go/app/inline/tourist-tax?d=lisbon&utm_source=share&utm_medium=tool", "a second tap adds nothing");
  assert.equal(shared.click(PLAY_ID), PLAY_ID);
  assert.equal(shared.events.length, 4, "the taps are still counted");
  const rewritten = loadCta(UA.desktop, "?month=5&nights=4", "https://nomadswipe.com/packing-list.html?month=5&nights=4&utm_source=share_sheet#city-lisbon");
  assert.equal(rewritten.click("/go/play/bar/packing-list"), "/go/play/bar/packing-list?utm_source=share&utm_medium=tool", "a tool that cleans its address on load keeps the tag");
  assert.equal(loadCta(UA.desktop, "?utm_source=share_sheets").click("/go/app/inline/tourist-tax"), "/go/app/inline/tourist-tax");
  assert.equal(loadCta(UA.desktop).click("/go/app/inline/tourist-tax"), "/go/app/inline/tourist-tax");
});
