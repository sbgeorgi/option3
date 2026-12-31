import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import handler, { config } from "../edge-functions/go.js";

// python -c "import sys; sys.path.insert(0,'tools'); import brandcheck; print(brandcheck.link('nomadswipe.com','x-y','early'))"
const PLAY_EARLY = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&utm_source=nomadswipe.com&utm_medium=early&utm_campaign=x-y&referrer=utm_source%3Dnomadswipe.com%26utm_medium%3Dearly%26utm_campaign%3Dx-y";
// brandcheck.link('nomadswipe.com','x-y','top') and ('nomadswipe.com','unknown','go')
const PLAY_TOP = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&utm_source=nomadswipe.com&utm_medium=top&utm_campaign=x-y&referrer=utm_source%3Dnomadswipe.com%26utm_medium%3Dtop%26utm_campaign%3Dx-y";
const PLAY_UNKNOWN = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&utm_source=nomadswipe.com&utm_medium=go&utm_campaign=unknown&referrer=utm_source%3Dnomadswipe.com%26utm_medium%3Dgo%26utm_campaign%3Dunknown";
const PLAY_INLINE = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&utm_source=nomadswipe.com&utm_medium=inline&utm_campaign=x-y&referrer=utm_source%3Dnomadswipe.com%26utm_medium%3Dinline%26utm_campaign%3Dx-y";
const APPSTORE = "https://apps.apple.com/app/id6825559595";
const NAV = { "sec-fetch-user": "?1", "sec-fetch-mode": "navigate" };
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15";

// Runs the handler with a faked fetch; returns the response and the ns_count bodies sent.
async function run(path, { ua = ANDROID, headers = NAV, method = "GET" } = {}) {
  const real = globalThis.fetch, sent = [], pending = [];
  globalThis.fetch = async (url, opts) => { sent.push({ url: String(url), body: JSON.parse(opts.body) }); return { ok: true }; };
  try {
    const req = new Request("https://nomadswipe.com" + path, { method, headers: { "user-agent": ua, ...headers } });
    const res = await handler(req, { waitUntil: (p) => pending.push(p) });
    await Promise.all(pending);
    return { res, sent };
  } finally { globalThis.fetch = real; }
}

test("play link equals brandcheck.link output", async () => {
  const { res, sent } = await run("/go/play/early/x-y");
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), PLAY_EARLY);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(sent.map((s) => s.body), [{ p_slug: "x-y", p_what: "early", p_device: "android" }]);
  assert.ok(sent[0].url.endsWith("/rpc/ns_count"));
});

test("counts only with sec-fetch-user ?1", async () => {
  const bad = [{}, { "sec-fetch-mode": "navigate" }, { "sec-fetch-user": "?1", "sec-fetch-mode": "no-cors" }, { ...NAV, purpose: "prefetch" }, { ...NAV, "sec-purpose": "prefetch;prerender" }];
  for (const headers of bad) {
    const { res, sent } = await run("/go/play/early/x-y", { headers });
    assert.equal(res.headers.get("location"), PLAY_EARLY);
    assert.equal(sent.length, 0, JSON.stringify(headers));
  }
  assert.equal((await run("/go/play/early/x-y", { method: "HEAD" })).sent.length, 0);
  assert.equal((await run("/go/play/early/x-y", { ua: "Googlebot/2.1 (+http://www.google.com/bot.html) more text" })).sent.length, 0);
  assert.equal((await run("/go/play/early/x-y", { ua: "short" })).sent.length, 0);
});

test("Safari and every iOS browser count on navigate + dest=document without sec-fetch-user (B45e8a6)", async () => {
  const SAFARI = { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
  assert.equal((await run("/go/ios/early/x-y", { ua: IPHONE, headers: SAFARI })).sent.length, 1);
  assert.equal((await run("/go/app/early/x-y", { ua: MAC, headers: SAFARI })).sent.length, 1);
  assert.equal((await run("/go/play/early/x-y", { ua: ANDROID, headers: SAFARI })).sent.length, 0);  // Chromium sends sec-fetch-user, so its absence is not a tap
  for (const headers of [{ "sec-fetch-mode": "navigate" }, { ...SAFARI, "sec-fetch-dest": "iframe" }, { ...SAFARI, "sec-fetch-mode": "no-cors" }, { ...SAFARI, purpose: "prefetch" }, { ...SAFARI, dnt: "1" }])
    assert.equal((await run("/go/ios/early/x-y", { ua: IPHONE, headers })).sent.length, 0, JSON.stringify(headers));
});

test("GPC and DNT are not counted", async () => {
  for (const h of [{ "sec-gpc": "1" }, { dnt: "1" }]) {
    const { res, sent } = await run("/go/play/early/x-y", { headers: { ...NAV, ...h } });
    assert.equal(res.status, 302);
    assert.equal(sent.length, 0);
  }
  assert.equal((await run("/go/play/early/x-y", { headers: { ...NAV, "sec-gpc": "0", dnt: "0" } })).sent.length, 1);
});

test("bad segments still redirect and never count", async () => {
  const cases = [
    ["/go/play/EARLY/x-y", PLAY_UNKNOWN], ["/go/play/early/X_Y", PLAY_UNKNOWN], ["/go/play/early", PLAY_UNKNOWN], ["/go/play", PLAY_UNKNOWN],
    ["/go/play/early/x-y/extra", PLAY_UNKNOWN], ["/go/play/early/" + "a".repeat(81), PLAY_UNKNOWN], ["/go/play/a/x", PLAY_UNKNOWN],
    ["/go/app/e/x/y", PLAY_UNKNOWN], ["/go/app/early", PLAY_UNKNOWN],
    ["/go/app", PLAY_UNKNOWN],
    ["/go/ios/bad_place/x", PLAY_UNKNOWN], ["/go/ios", PLAY_UNKNOWN],
    ["/go/other/early/x", "/"], ["/go/", "/"], ["/go", "/"],
  ];
  for (const [path, loc] of cases) {
    const { res, sent } = await run(path);
    assert.equal(res.status, 302, path);
    assert.equal(res.headers.get("location"), loc, path);
    assert.equal(sent.length, 0, path);
  }
});

test("placement with a hyphen never counts", async () => {
  const { res, sent } = await run("/go/play/wl-top/x-y");
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), PLAY_UNKNOWN);
  assert.equal(sent.length, 0);
});

test("app routes android/ios/other with relative Location for site targets", async () => {
  let r = await run("/go/app/top/x-y", { ua: ANDROID });
  assert.equal(r.res.headers.get("location"), PLAY_TOP);
  assert.equal(r.sent[0].body.p_what, "top");
  r = await run("/go/app/mid/x-y", { ua: IPHONE });
  assert.equal(r.res.headers.get("location").split("?ct=")[0], APPSTORE);  // iPhone launch (c6bed0c): straight to the App Store
  assert.deepEqual(r.sent.map((s) => s.body), [{ p_slug: "x-y", p_what: "as-mid", p_device: "ios" }]);
  r = await run("/go/app/top/x-y", { ua: MAC, headers: { ...NAV, referer: "https://nomadswipe.com/x-y.html" } });
  assert.equal(r.res.headers.get("location"), "/get?s=x-y");
  assert.deepEqual(r.sent.map((s) => s.body), [{ p_slug: "x-y", p_what: "get-top", p_device: "mac" }]);
});

test("bare or bad /go/app sends Macintosh (incl. iPadOS Safari) and other desktops to /get, never Play", async () => {
  for (const path of ["/go/app", "/go/app/early", "/go/app/e/x/y"]) {
    const { res, sent } = await run(path, { ua: MAC });
    assert.equal(res.headers.get("location"), "/get", path);
    assert.equal(sent.length, 0, path);
  }
  const win = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36";
  assert.equal((await run("/go/app", { ua: win })).res.headers.get("location"), "/get");
  assert.equal((await run("/go/app", { ua: IPHONE })).res.headers.get("location").split("?ct=")[0], APPSTORE);
});

test("ios link goes to the App Store and counts as-<placement>", async () => {
  const { res, sent } = await run("/go/ios/page/iphone", { ua: IPHONE });
  assert.equal(res.headers.get("location").split("?ct=")[0], APPSTORE);
  assert.deepEqual(sent.map((s) => s.body), [{ p_slug: "iphone", p_what: "as-page", p_device: "ios" }]);
});

test("a throwing fetch, a throwing context or a malformed request still redirects", async () => {
  const real = globalThis.fetch;
  const req = () => new Request("https://nomadswipe.com/go/play/early/x-y", { headers: { "user-agent": ANDROID, ...NAV } });
  try {
    globalThis.fetch = async () => { throw new Error("boom"); };
    const pending = [];
    let res = await handler(req(), { waitUntil: (p) => pending.push(p) });
    await Promise.all(pending);
    assert.equal(res.headers.get("location"), PLAY_EARLY);
    res = await handler(req(), { waitUntil() { throw new Error("ctx"); } });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), PLAY_EARLY);
    res = await handler({ url: "nope", headers: null }, {});
    assert.equal(res.status, 302);
    assert.match(res.headers.get("location"), /^https:\/\/play\.google\.com\/.*utm_campaign=fallback/);
    // no waitUntil: the redirect waits at most about 1 s for a stuck count
    globalThis.fetch = () => new Promise(() => {});
    const t = Date.now();
    res = await handler(req(), {});
    assert.equal(res.headers.get("location"), PLAY_EARLY);
    assert.ok(Date.now() - t < 2500);
  } finally { globalThis.fetch = real; }
});

test("android in-app browsers get an intent:// link with the https link as fallback; Chrome and other devices do not", async () => {
  const WV = "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Version/4.0 Chrome/120 Mobile Safari/537.36";
  const FB = ANDROID + " [FBAN/EMA;FBLC/en_US;FBAV/400.0]";
  const want = "intent://details?" + PLAY_EARLY.split("?")[1] + "#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=" + encodeURIComponent(PLAY_EARLY) + ";end";
  for (const ua of [WV, FB]) {
    const { res, sent } = await run("/go/play/early/x-y", { ua });
    assert.equal(res.headers.get("location"), want);
    assert.equal(sent.length <= 1, true);
  }
  assert.equal((await run("/go/play/early/x-y", { ua: ANDROID })).res.headers.get("location"), PLAY_EARLY);
  assert.equal((await run("/go/play/early/x-y", { ua: IPHONE + " FBAN/FBIOS" })).res.headers.get("location").split("?ct=")[0], APPSTORE);
  assert.equal((await run("/go/app/top/x-y", { ua: WV })).res.headers.get("location").startsWith("intent://details?"), true);
  assert.equal((await run("/go/app/top/x-y", { ua: MAC })).res.headers.get("location"), "/get?s=x-y");
});

test("chromebooks on /go/app get Play with utm_medium=chromeos, not the QR page", async () => {
  const CROS = "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/124.0 Safari/537.36";
  const loc = (await run("/go/app/early/x-y", { ua: CROS })).res.headers.get("location");
  assert.ok(loc.startsWith("https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&utm_source=nomadswipe.com&utm_medium=chromeos&utm_campaign=x-y"));
});

test("/go/play and /go/ios are device-aware: 4 UA x route cases, desktop and tags unchanged (B09a022)", async () => {
  const play = await run("/go/play/inline/x-y", { ua: IPHONE });
  assert.equal(play.res.headers.get("location").split("?ct=")[0], APPSTORE);
  assert.deepEqual(play.sent.map((s) => s.body), [{ p_slug: "x-y", p_what: "as-inline", p_device: "ios" }]);
  const ios = await run("/go/ios/inline/x-y", { ua: ANDROID });
  assert.equal(ios.res.headers.get("location"), PLAY_INLINE);
  assert.deepEqual(ios.sent.map((s) => s.body), [{ p_slug: "x-y", p_what: "inline", p_device: "android" }]);
  const playA = await run("/go/play/inline/x-y", { ua: ANDROID });
  assert.equal(playA.res.headers.get("location"), PLAY_INLINE);
  assert.deepEqual(playA.sent.map((s) => s.body), [{ p_slug: "x-y", p_what: "inline", p_device: "android" }]);
  const iosI = await run("/go/ios/inline/x-y", { ua: IPHONE });
  assert.equal(iosI.res.headers.get("location").split("?ct=")[0], APPSTORE);
  assert.deepEqual(iosI.sent.map((s) => s.body), [{ p_slug: "x-y", p_what: "as-inline", p_device: "ios" }]);
  // desktop keeps the old targets
  assert.equal((await run("/go/play/inline/x-y", { ua: MAC })).res.headers.get("location"), PLAY_INLINE);
  assert.equal((await run("/go/ios/inline/x-y", { ua: MAC })).res.headers.get("location").split("?ct=")[0], APPSTORE);
  // bad path: iPhone never gets Play, Android never gets the App Store
  assert.equal((await run("/go/play", { ua: IPHONE })).res.headers.get("location").split("?ct=")[0], APPSTORE);
  assert.equal((await run("/go/ios", { ua: ANDROID })).res.headers.get("location"), PLAY_UNKNOWN);
  // android in-app browser on /go/ios gets the intent link
  const WV = "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Version/4.0 Chrome/120 Mobile Safari/537.36";
  assert.ok((await run("/go/ios/inline/x-y", { ua: WV })).res.headers.get("location").startsWith("intent://details?"));
});

test("a computer's article tap counts as a tap only with our own Referer; without it, as ext-<what> (B16f6f0)", async () => {
  const what = async (path, ua, referer) => (await run(path, { ua, headers: referer ? { ...NAV, referer } : NAV })).sent.map((s) => s.body.p_what);
  const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36";
  assert.deepEqual(await what("/go/play/early/x-y", WIN, "https://nomadswipe.com/x-y.html"), ["early"]);
  for (const bad of ["", "https://www.google.com/", "https://nomadswipe.com.evil.test/", "nonsense"]) assert.deepEqual(await what("/go/play/early/x-y", WIN, bad), ["ext-early"], bad);
  assert.deepEqual(await what("/go/app/closing/x-y", WIN), ["ext-get-closing"]);
  assert.deepEqual(await what("/go/play/early/x-y", ANDROID), ["early"]);  // phones: in-app browsers often drop the Referer
  for (const p of ["qr", "email", "ics"]) assert.deepEqual(await what("/go/play/" + p + "/x-y", WIN), [p]);
  assert.ok("ext-get-closing".length <= 24);  // ns_count drops longer names
});

test("config", () => { assert.deepEqual(config, { path: "/go/*", onError: "bypass" }); });

test("city page Play link carries utm_content=city-<slug> in the encoded referrer; other pages do not", async () => {
  const want = "&referrer=utm_source%3Dnomadswipe.com%26utm_medium%3Dearly%26utm_campaign%3Dlisbon-2-day-itinerary%26utm_content%3Dcity-lisbon";
  for (const path of ["/go/play/early/lisbon-2-day-itinerary", "/go/app/early/lisbon-2-day-itinerary"]) {
    const loc = (await run(path, { ua: ANDROID })).res.headers.get("location");
    assert.ok(loc.endsWith(want), loc);
    assert.ok(loc.includes("&utm_source=nomadswipe.com&utm_medium=early&utm_campaign=lisbon-2-day-itinerary&utm_content=city-lisbon&referrer="));
  }
  for (const [slug, city] of [["athens-two-day-itinerary", "athens"], ["best-travel-app-for-amsterdam", "amsterdam"], ["how-to-plan-a-trip-to-mexico-city", "mexico-city"]])
    assert.ok((await run("/go/play/top/" + slug)).res.headers.get("location").endsWith(`utm_content%3Dcity-${city}`), slug);
  for (const slug of ["lisbon-vs-barcelona", "wanderlog-alternatives", "x-y"])
    assert.ok(!(await run("/go/play/top/" + slug)).res.headers.get("location").includes("utm_content"), slug);
});

test("?d=<city slug> adds nsdest to the Play referrer; a bad slug is dropped", async () => {
  const loc = (await run("/go/play/inline/x-y?d=new-york-city")).res.headers.get("location");
  assert.equal(new URL(loc).searchParams.get("referrer"), "utm_source=nomadswipe.com&utm_medium=inline&utm_campaign=x-y&nsdest=new-york-city");
  for (const d of ["a%26b", "-x", "x--y", "a".repeat(65), ""]) assert.equal((await run("/go/play/inline/x-y?d=" + d)).res.headers.get("location"), (await run("/go/play/inline/x-y")).res.headers.get("location"));
});

test("a city whose name opens the wrong country in the app is renamed or left out (B217a04)", async () => {
  const ref = async (p) => new URL((await run(p)).res.headers.get("location")).searchParams.get("referrer");
  assert.match(await ref("/go/play/inline/x-y?d=bali"), /&nsdest=denpasar$/);
  assert.doesNotMatch(await ref("/go/play/inline/x-y?d=las-vegas"), /nsdest/);
  assert.doesNotMatch(await ref("/go/play/inline/las-vegas-2-day-itinerary"), /city-/);
  assert.match(await ref("/go/play/inline/lisbon-2-day-itinerary"), /utm_content=city-lisbon/);
  assert.match(await ref("/go/play/inline/5-days-in-nyc-itinerary"), /utm_content=city-new-york-city/);
});

test("a computer keeps s and d on the way to /get; a bad d is dropped (B2902da)", async () => {
  const loc = async (p) => (await run(p, { ua: MAC })).res.headers.get("location");
  assert.equal(await loc("/go/app/top/x-y?d=lisbon"), "/get?s=x-y&d=lisbon");
  assert.equal(await loc("/go/app?d=lisbon"), "/get?d=lisbon");
  for (const d of ["a%26b", "-x", "a".repeat(65), ""]) assert.equal(await loc("/go/app/top/x-y?d=" + d), "/get?s=x-y");
});

test("get.html: s or d set draws the QR and the email and WhatsApp links for the same phone link (B2902da)", () => {
  const html = readFileSync(new URL("../../get.html", import.meta.url), "utf8");
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((x) => x.includes("nsPhoneLink"));
  const hrefs = [...html.matchAll(/data-handoff="(?:email|whatsapp)" href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(hrefs.length, 2);
  const render = (search) => {
    let ready, data = "";
    const img = { src: "static" }, links = hrefs.map((h) => ({ href: h, getAttribute: () => h, addEventListener() {} }));
    const document = { addEventListener: (n, f) => { ready = f; }, querySelector: () => img, getElementById: () => ({ addEventListener() {} }),
      querySelectorAll: (q) => (q.includes("data-handoff") ? links : []) };
    const window = { NSGet: { s: "x", d: "computer", play: "" }, qrcode: true };
    const qrcode = () => ({ addData: (x) => { data = x; }, make() {}, createDataURL: () => "data:qr" });
    new Function("window", "document", "location", "qrcode", script)(window, document, { search }, qrcode);
    ready();
    return { img: img.src, data, links: links.map((a) => decodeURIComponent(a.href)) };
  };
  for (const [search, link] of [["?s=itinerary-to-map&d=lisbon", "https://nomadswipe.com/go/app/qr/itinerary-to-map?d=lisbon"],
    ["?s=top", "https://nomadswipe.com/go/app/qr/top"], ["?d=new-york-city", "https://nomadswipe.com/go/app/qr/get?d=new-york-city"],
    ["?utm_source=a", "https://nomadswipe.com/go/app/qr/get?utm_source=a"]]) {
    const r = render(search);
    assert.equal(r.data, link); assert.equal(r.img, "data:qr");
    for (const h of r.links) assert.ok(h.endsWith(": " + link), h);
  }
  for (const search of ["", "?utm_source=a%26b", "?s=%22%3E&d=a%26b"]) {
    const r = render(search);
    assert.equal(r.img, "static"); assert.equal(r.data, "");
    for (const h of r.links) assert.ok(h.endsWith("/go/app/qr/get"), h);
  }
});

test("in-app browsers of Telegram and WhatsApp count as people, their link previews do not (B6b41e5)", async () => {
  const { isHuman } = await import("../lib/ns-count.js");
  const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36";
  for (const ua of [android + " Telegram-Android/11.3.3 (Google Pixel 8; Android 14; SDK 34; HIGH)", android + " WhatsApp/2.24.20.89"]) assert.equal(isHuman(ua), true, ua);
  for (const ua of ["TelegramBot (like TwitterBot)", "WhatsApp/2.24.20.89 A", "WhatsApp/2.23.18.78 i"]) assert.equal(isHuman(ua), false, ua);
});

test("iPhone venue and coliving taps open their custom product pages; other places keep the plain link (Ba59957)", async () => {
  const to = async (path) => (await run(path, { ua: IPHONE })).res.headers.get("location");
  for (const kind of ["app", "play", "ios"]) {
    assert.equal(await to(`/go/${kind}/venue/x`), `${APPSTORE}?ppid=96f4a65b-bb83-4544-9caa-97508dc62812&ct=venue-x`);
    assert.equal(await to(`/go/${kind}/coliving/lisbon`), `${APPSTORE}?ppid=84563925-33d7-4eea-a75f-d3490704c8a3&ct=coliving-lisbon`);
    for (const place of ["mid", "venues", "constructor"]) assert.equal(await to(`/go/${kind}/${place}/x`), `${APPSTORE}?ct=${place}-x`);
  }
});

test("a city feed link on a computer opens that city's web deck; phones and cities without a deck are unchanged (Bc821c4)", async () => {
  const at = async (path, ua) => (await run(path, { ua })).res.headers.get("location");
  assert.equal(await at("/go/app/feed/lisbon?utm_source=city-feed&utm_medium=atom&utm_content=city-lisbon", MAC), "/discover?city=lisbon&utm_source=city-feed&utm_medium=atom&utm_content=city-lisbon");
  assert.equal(await at("/go/app/feed/lisbon", "Feedly/1.0"), "/discover?city=lisbon");
  assert.equal(await at("/go/app/feed/tokyo", MAC), "/get?s=tokyo");
  assert.equal(await at("/go/app/top/lisbon", MAC), "/get?s=lisbon");
  assert.match(await at("/go/app/feed/lisbon", IPHONE), /^https:\/\/apps\.apple\.com\//);
  const list = readFileSync(new URL("../../static/ns/dest.js", import.meta.url), "utf8").match(/var DECKS = ("[^"]+")/)[1];
  assert.ok(readFileSync(new URL("../edge-functions/go.js", import.meta.url), "utf8").includes(`const DECKS = ${list}.split`));  // one list, two files
});

test("/get on Android reports its script-opened Play visit once, without a tap; opt-outs, bots and other pages do not count (B66374e)", async () => {
  const beacon = { "sec-fetch-site": "same-origin", "sec-fetch-mode": "no-cors" }, post = (o = {}) => run("/go/play/get/auto", { method: "POST", headers: beacon, ...o });
  const { res, sent } = await post();
  assert.equal(res.status, 204);
  assert.deepEqual(sent.map((s) => s.body), [{ p_slug: "get", p_what: "auto-get", p_device: "android" }]);
  for (const o of [{ headers: { ...beacon, "sec-gpc": "1" } }, { headers: { "sec-fetch-site": "cross-site" } }, { ua: IPHONE }, { ua: MAC }, { ua: "Googlebot/2.1 Android (+http://www.google.com/bot.html)" }]) assert.equal((await post(o)).sent.length, 0, JSON.stringify(o));
  assert.equal((await run("/go/play/early/x-y", { method: "POST", headers: beacon })).sent.length, 0);
  for (const f of ["get", "de/get", "es/get", "fr/get", "id/get", "it/get", "pt/get"])
    assert.match(readFileSync(new URL(`../../${f}.html`, import.meta.url), "utf8"), /if\(NSGet\.go\)\{try\{navigator\.sendBeacon\("\/go\/play\/get\/auto"\)\}catch\(e\)\{\}location\.replace\(/, f);
});
