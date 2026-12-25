// Run: node --test tests/go-intent.test.js
// Bbd8b97: on Android Chrome, /go links with placement ics or feed open the installed app. The fallback is the same link
// marked nsweb=1, which answers the plain Play 302.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ORIGIN = "https://nomadswipe.com";
const chrome = (v) => `Mozilla/5.0 (${v}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36`;
const ANDROID = chrome("Linux; Android 10; K");
const OTHERS = {
  webview: "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36",
  oldWebview: "Mozilla/5.0 (Linux; Android 4.4; Nexus 5) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/30.0.0.0 Mobile Safari/537.36",
  gsa: ANDROID + " GSA/15.1",
  facebook: ANDROID + " [FBAN/EMA;FBAV/400.0]",
  samsung: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36",
  edge: ANDROID + " EdgA/130.0.0.0",
  opera: ANDROID + " OPR/85.0.0.0",
  firefox: "Mozilla/5.0 (Android 14; Mobile; rv:130.0) Gecko/130.0 Firefox/130.0",
  googlebot: ANDROID + " (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
};
const TAP = { "sec-fetch-user": "?1", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };

const edge = import(pathToFileURL(path.join(__dirname, "..", "netlify/edge-functions/go.js"))).then((m) => m.default);
// Returns the Location and the site_counts calls the request made; fetch is stubbed, so nothing leaves the machine.
const get = async (url, ua, headers = TAP) => {
  const counted = [], real = globalThis.fetch;
  globalThis.fetch = async (_, init) => { counted.push(JSON.parse(init.body)); return new Response("null"); };
  try {
    const r = await (await edge)(new Request(new URL(url, ORIGIN), { headers: { "user-agent": ua, ...headers } }), {});
    assert.equal(r.status, 302);
    return { loc: r.headers.get("location"), counted };
  } finally { globalThis.fetch = real; }
};
const fallbackOf = (loc) => {
  const m = /^intent:\/\/home#Intent;scheme=nomadswipe;package=com\.gchertkov\.SwipeNomad;S\.browser_fallback_url=([^;]+);end$/.exec(loc);
  assert.ok(m, loc);
  return new URL(decodeURIComponent(m[1]));
};
const play = (medium, slug, extra = "") => {
  const q = `utm_source=nomadswipe.com&utm_medium=${medium}&utm_campaign=${slug}`;
  return `https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&${q}&referrer=${encodeURIComponent(q + extra)}`;
};

test("Android Chrome, ics and feed: app intent, then one hop to Play with the same referrer, counted once", async () => {
  for (const p of ["/go/app/ics/porto-2027?d=porto&nsdates=2027-05-01", "/go/app/feed/athens?utm_source=friend", "/go/play/ics/porto-2027", "/go/ios/feed/athens"]) {
    const first = await get(p, ANDROID);
    const web = fallbackOf(first.loc);
    assert.equal(web.origin + web.pathname, ORIGIN + p.split("?")[0]);
    assert.equal(web.searchParams.get("nsweb"), "1");
    const second = await get(web.href, ANDROID);
    // exactly what this link answered before: an unchanged Android browser gets the same Play URL
    assert.equal(second.loc, (await get(p, OTHERS.samsung)).loc, p);
    assert.equal(first.counted.length, 1, p);
    assert.equal(second.counted.length, 0, p);
  }
  assert.equal((await get(fallbackOf((await get("/go/app/ics/porto-2027", ANDROID)).loc).href, ANDROID)).loc, play("ics", "porto-2027"));
});

test("the marker never answers an intent, with or without tap headers, and never counts", async () => {
  for (const headers of [TAP, {}]) {
    const r = await get("/go/app/ics/porto-2027?nsweb=1", ANDROID, headers);
    assert.equal(r.loc, play("ics", "porto-2027"));
    assert.equal(r.counted.length, 0);
  }
});

test("the reading of the item's metric: a short Android Chrome user agent gets the intent", async () => {
  assert.match((await get("/go/app/ics/porto-2027", "Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile")).loc, /^intent:\/\/home#/);
});

test("every other placement answers as before, marker or not", async () => {
  for (const place of ["quiz", "qr", "icsx", "feeds"]) {
    for (const q of ["", "?nsweb=1"]) {
      const r = await get(`/go/app/${place}/porto-2027${q}`, ANDROID);
      assert.equal(r.loc, play(place, "porto-2027"));
      assert.equal(r.counted.length, 1);
    }
  }
  assert.equal((await get("/go/app/ics/bad/extra", ANDROID)).loc, play("go", "unknown"));
});

test("ics and feed in every other browser answer as before", async () => {
  const app = (ua) => get("/go/app/ics/porto-2027", ua);
  for (const k of ["samsung", "edge", "opera", "firefox", "googlebot"]) assert.equal((await app(OTHERS[k])).loc, play("ics", "porto-2027"), k);
  // in-app browsers keep the Play-app intent they had
  for (const k of ["webview", "gsa", "facebook"]) assert.match((await app(OTHERS[k])).loc, /^intent:\/\/details\?/, k);
  assert.equal((await app(OTHERS.oldWebview)).loc.startsWith("intent://home"), false);
  assert.match((await app(OTHERS.iphone)).loc, /^https:\/\/apps\.apple\.com\//);
  assert.equal((await app(OTHERS.windows)).loc, "/get?s=porto-2027");
  // a marker from another browser changes nothing, the count included
  const s = await get("/go/app/ics/porto-2027?nsweb=1", OTHERS.samsung);
  assert.equal(s.loc, play("ics", "porto-2027"));
  assert.equal(s.counted.length, 1);
});
