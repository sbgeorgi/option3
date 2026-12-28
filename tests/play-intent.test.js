// Run: node --test tests/play-intent.test.js
// Direct Play badges (home, /pt, /trip-card, /get) use the go.js in-app rule through static/consent.js (Babd7df).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const FB = CHROME + " [FBAN/EMA;FBAV/400.0]", IPHONE_FB = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) FBAN/FBIOS";
const intent = (h) => "intent://details?" + h.split("?")[1] + "#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=" + encodeURIComponent(h) + ";end";

function click(ua, href) {
  const on = {}, el = () => ({ style: {}, setAttribute() {}, appendChild() {}, classList: { add() {}, remove() {} } });
  const window = { addEventListener() {} }, document = { readyState: "loading", documentElement: el(), head: el(), cookie: "", createElement: el, querySelectorAll: () => [], getElementById: () => null, addEventListener: (n, f) => { (on[n] = on[n] || []).push(f); } };
  vm.runInNewContext(read("static/consent.js"), { window, document, navigator: { userAgent: ua, language: "en" }, location: { pathname: "/", hostname: "nomadswipe.com" }, localStorage: { getItem: () => null, setItem() {} }, encodeURIComponent, Date });
  const a = { href };
  (on.click || []).forEach((f) => f({ target: { closest: () => a } }));
  return { href: a.href, window };
}

for (const file of ["trip-card/index.html"]) { // the home pages go through /go/, which hands off itself: netlify/tests/store-badges.test.mjs
  test(file + ": in-app Android gets the intent link with its own tags; others keep the https link", () => {
    const html = read(file), href = /href="(https:\/\/play\.google\.com\/store\/apps\/details[^"]+)"/.exec(html)[1].replace(/&amp;/g, "&");
    assert.ok(html.includes('src="/static/consent.js"'));
    assert.equal(click(FB, href).href, intent(href));
    assert.equal(click(CHROME, href).href, href);
    assert.equal(click(IPHONE_FB, href).href, href);
    assert.equal(click(FB, intent(href)).href, intent(href));
  });
}

for (const file of ["index.html", "pt/index.html"]) test(file + ": Android readers do not see the App Store badge (Bcb9300)", () => {
  const html = read(file);
  assert.ok(html.includes("html.ns-android #ios{display:none}"));
  assert.ok(html.includes('if (/Android|CrOS/.test(navigator.userAgent)) document.documentElement.classList.add("ns-android");'));
});

// The redirect sits in the head, before anything that fetches fonts (B7f180c).
const headScripts = (html) => {
  const m = /<script>\s*(\(function\(\)\{\s*var q=[\s\S]*?)<\/script>\s*<script src="\/static\/consent\.js"><\/script>\s*<script>(if\(NSGet\.go\)[^<]*)<\/script>/.exec(html);
  assert.ok(m && m.index < html.indexOf("fonts.css") && !/<link rel="preload"[^>]*as="font"/.test(html));
  return m[1] + m[2];
};
function getPage(file, ua, search) {
  let to; const fonts = [], el = { setAttribute() {} }, { window } = click(ua, "");
  const box = { navigator: { userAgent: ua, maxTouchPoints: 0 }, location: { search, replace: (u) => { to = u; } },
    document: { documentElement: el, createElement: () => ({}), head: { appendChild: (l) => fonts.push(l.href) } } };
  box.window = box; box.nsPlayHref = window.nsPlayHref;
  vm.runInNewContext(headScripts(read(file)), box);
  return { to, fonts, play: box.NSGet.play };
}

test("/get sends in-app Android to the intent link and Chrome to the https link", () => {
  for (const ua of [FB, CHROME]) {
    const r = getPage("get.html", ua, "?s=hero");
    assert.equal(r.to, ua === FB ? intent(r.play) : r.play);
    assert.deepEqual(r.fonts, []);
  }
});

test("every /get page leaves for Play in the head on Android, and stays for ?as= and other devices", () => {
  for (const f of ["get.html", ...["es", "pt", "de", "it", "fr", "id"].map((l) => l + "/get.html")]) {
    const r = getPage(f, CHROME, "?s=hero");
    assert.equal(r.to, r.play, f);
    const fonts = f === "get.html" ? 2 : 0;
    for (const [ua, q] of [[CHROME, "?as=ios"], [CHROME, "?as=android"], [IPHONE_FB, ""]]) {
      const s = getPage(f, ua, q);
      assert.equal(s.to, undefined, f + q);
      assert.equal(s.fonts.length, fonts, f + q);
    }
  }
});
