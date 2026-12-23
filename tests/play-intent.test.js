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

for (const file of ["index.html", "pt/index.html", "trip-card/index.html"]) {
  test(file + ": in-app Android gets the intent link with its own tags; others keep the https link", () => {
    const html = read(file), href = /href="(https:\/\/play\.google\.com\/store\/apps\/details[^"]+)"/.exec(html)[1].replace(/&amp;/g, "&");
    assert.ok(html.includes('src="/static/consent.js"'));
    assert.equal(click(FB, href).href, intent(href));
    assert.equal(click(CHROME, href).href, href);
    assert.equal(click(IPHONE_FB, href).href, href);
    assert.equal(click(FB, intent(href)).href, intent(href));
  });
}

test("/get sends in-app Android to the intent link and Chrome to the https link", () => {
  const html = read("get.html"), src = /<script>\s*(\(function\(\)\{\s*var q=[\s\S]*?)<\/script>/.exec(html)[1];
  assert.ok(html.indexOf('src="/static/consent.js"') < html.indexOf(src));
  for (const ua of [FB, CHROME]) {
    let to; const { window } = click(ua, "");
    const el = { hidden: false, setAttribute() {} };
    const box = { navigator: { userAgent: ua, maxTouchPoints: 5 }, location: { search: "?s=hero", replace: (u) => { to = u; } }, document: { documentElement: el, getElementById: () => el } };
    box.window = box; box.nsPlayHref = window.nsPlayHref;
    vm.runInNewContext(src, box);
    assert.equal(to, ua === FB ? intent(box.NSGet.play) : box.NSGet.play);
  }
});
