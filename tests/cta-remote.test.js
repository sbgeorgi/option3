// Run: node --test tests/cta-remote.test.js
// Bb9fcd7: computer readers get a "Play can install it on your Android phone" link in the QR row; go.js sends a computer to the Play web listing and counts it as "remote".
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SRC = fs.readFileSync(path.join(__dirname, "../static/ns/cta.js"), "utf8");
const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

// Runs the real cta.js on a page with one authored QR row (.ns-ask .ns-desk) and returns what it appended to the row.
function run(ua, { lang = "en", slug = "barcelona-2-day-itinerary", mouse = true } = {}) {
  const added = [], events = [], listeners = {};
  const row = { querySelector: () => null, querySelectorAll: () => [], appendChild: (x) => added.push(x) };
  const el = () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, querySelector: () => ({ addEventListener() {} }) });
  const doc = {
    currentScript: { getAttribute: (k) => (k === "data-slug" ? slug : null) },
    documentElement: { lang, classList: { add() {}, contains: () => false } },
    head: { appendChild() {} },
    body: { appendChild() {}, insertBefore() {}, style: {} },
    referrer: "",
    querySelector: () => null,
    querySelectorAll: (s) => (s.includes(".ns-ask .ns-desk") ? [row] : []),
    createElement: el,
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const sandbox = {
    document: doc,
    navigator: { userAgent: ua, platform: "Win32", maxTouchPoints: 0 },
    location: { search: "" },
    matchMedia: () => ({ matches: mouse }),
    sessionStorage: { getItem: () => null, setItem() {} },
    localStorage: { getItem: () => null, setItem() {} },
    gtag: (cmd, name, params) => { if (cmd === "event") events.push({ name, params }); },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(SRC, sandbox);
  const link = added.find((a) => String(a.href).startsWith("/go/play/remote/"));
  const click = (a) => listeners.click({ target: { closest: (s) => (s.includes("play.google.com") ? { getAttribute: (k) => (k === "href" ? a.href : null) } : null) } });
  return { link, click, events };
}

test("computer: the QR row gets the remote-install link in the page language", () => {
  const en = run(WIN);
  assert.equal(en.link.href, "/go/play/remote/barcelona-2-day-itinerary");
  assert.equal(en.link.textContent, "Signed in to Google? Play can install it on your Android phone from this computer");
  assert.match(run(WIN, { lang: "pt-BR" }).link.textContent, /^Conectado ao Google\? .*Android/);
  assert.match(run(WIN, { lang: "es" }).link.textContent, /^¿Con la sesión de Google iniciada\? .*Android/);
  assert.equal(run(WIN, { slug: "" }).link.href, "/go/play/remote/site");
  en.click(en.link);
  assert.equal(en.events[0].name, "play_click");
  assert.equal(en.events[0].params.placement, "remote");
});

test("phones, touch screens and /get pages get no such link", () => {
  assert.equal(run(ANDROID, { mouse: false }).link, undefined);
  assert.equal(run(IPHONE, { mouse: false }).link, undefined);
  assert.equal(run(WIN, { mouse: false }).link, undefined);
  assert.equal(run(WIN, { slug: "get" }).link, undefined);
});

test("go.js: a computer lands on the Play web listing and the tap is counted as remote", async () => {
  const { default: go } = await import("../netlify/edge-functions/go.js");
  const real = globalThis.fetch, sent = [];
  globalThis.fetch = async (u, o) => { sent.push(JSON.parse(o.body)); return new Response(null); };
  try {
    const headers = { "user-agent": WIN, "sec-fetch-user": "?1", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
    const res = await go(new Request("https://nomadswipe.com/go/play/remote/barcelona-2-day-itinerary", { headers }), {});
    assert.equal(res.status, 302);
    assert.match(res.headers.get("location"), /^https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.gchertkov\.SwipeNomad&utm_source=nomadswipe\.com&utm_medium=remote&utm_campaign=barcelona-2-day-itinerary&/);
    assert.deepEqual(sent, [{ p_slug: "barcelona-2-day-itinerary", p_what: "remote", p_device: "windows" }]);
  } finally { globalThis.fetch = real; }
});
