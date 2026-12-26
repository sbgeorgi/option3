// cta.js copies nomadswipe:city=<slug> on the iPhone store tap (user gesture); this checks the token builder and the tap hook.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../../static/ns/cta.js", import.meta.url), "utf8");
function load(slug, city) {
  const copied = [], listeners = {};
  const sc = { getAttribute: (k) => (k === "data-slug" ? slug : k === "data-city" ? city || null : null) };
  const el = { classList: { add() {}, contains: () => false } };
  const doc = { currentScript: sc, documentElement: el, querySelectorAll: () => [], querySelector: () => null, head: { appendChild() {} }, addEventListener: (t, f) => (listeners[t] = f), createElement: () => ({}) };
  const nav = { userAgent: "iPhone", platform: "iPhone", maxTouchPoints: 5, clipboard: { writeText: (t) => (copied.push(t), Promise.resolve()) } };
  const win = { };
  vm.runInNewContext(src, { document: doc, navigator: nav, window: win, location: { search: "", href: "", pathname: "/" }, localStorage: { getItem: () => null, setItem() {} }, matchMedia: () => ({ matches: false }), setTimeout, gtag: undefined, console }, { timeout: 2000 });
  return { win, copied, click: (href) => listeners.click({ target: { closest: (sel) => (sel.includes("/go/") ? { getAttribute: (k) => (k === "href" ? href : null) } : null) } }) };
}
test("token from slug and data-city", () => {
  assert.equal(load("barcelona-2-day-itinerary").win.NS.cityToken(), "nomadswipe:city=barcelona");
  assert.equal(load("new-york-city-3-days-itinerary").win.NS.cityToken(), "nomadswipe:city=new-york-city");
  assert.equal(load("best-trip-planner-apps-2026", "rome").win.NS.cityToken(), "nomadswipe:city=rome");
  assert.equal(load("best-trip-planner-apps-2026").win.NS.cityToken(), "");
  assert.equal(load("x", "Bad City!").win.NS.cityToken(), "");
});
test("iPhone store tap copies, Play tap does not", () => {
  const p = load("lisbon-2-day-itinerary");
  p.click("/go/play/early/lisbon-2-day-itinerary");
  assert.deepEqual(p.copied, []);
  p.click("/go/ios/early/lisbon-2-day-itinerary");
  assert.deepEqual(p.copied, ["nomadswipe:city=lisbon"]);
});
test("names the app resolves to another country are renamed or left out, as in go.js", () => {
  assert.equal(load("las-vegas-2-day-itinerary").win.NS.cityToken(), "");
  assert.equal(load("bali-7-day-itinerary").win.NS.cityToken(), "nomadswipe:city=denpasar");
  assert.equal(load("x", "valencia").win.NS.cityToken(), "");
  const map = (t) => /APP_CITY = (\{[^}]*\})/.exec(t)[1];
  const go = map(readFileSync(new URL("../edge-functions/go.js", import.meta.url), "utf8"));
  assert.equal(map(src), go);
  assert.equal(map(readFileSync(new URL("../../embed/trip-card/index.html", import.meta.url), "utf8")), go); // the WordPress card
});
