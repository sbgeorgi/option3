import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import handler, { classify, inCidr, config } from "../edge-functions/agent-log.js";

const U = "https://nomadswipe.com/alternatives/x.html";
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36";

test("fetch agents", () => {
  for (const t of ["ChatGPT-User", "OAI-SearchBot", "GPTBot", "PerplexityBot", "Perplexity-User", "Claude-User", "Claude-SearchBot", "ClaudeBot", "DuckAssistBot", "MistralAI-User", "meta-externalagent", "Amazonbot", "Google-CloudVertexBot", "Bytespider", "CCBot"])
    assert.deepEqual(classify(`Mozilla/5.0 (compatible; ${t}/1.0; +https://x)`, null, U), { agent: t, kind: "fetch", path: "/alternatives/x.html" });
});
test("referrals", () => {
  assert.deepEqual(classify(CHROME, "https://www.perplexity.ai/search?q=x", U), { agent: "perplexity.ai", kind: "referral", path: "/alternatives/x.html" });
  assert.equal(classify(CHROME, null, U + "?utm_source=chatgpt.com").agent, "chatgpt.com");
  assert.equal(classify(CHROME, "https://gemini.google.com/", U).kind, "referral");
});
test("null, query dropped, long path cut", () => {
  assert.equal(classify(CHROME, "https://google.com/", U), null);
  assert.equal(classify(CHROME, null, U + "?utm_source=newsletter"), null);
  assert.equal(classify("ClaudeBot", null, U + "?a=1").path, "/alternatives/x.html");
  assert.equal(classify("ClaudeBot", null, "https://a.com/" + "a".repeat(300)).path.length, 200);
});
test("feed readers and calendar apps, only on feeds and .ics; MCP clients only on POST /mcp", () => {
  const at = (ua, path, method) => classify(ua, null, "https://nomadswipe.com" + path, method);
  assert.deepEqual(at("Google-Calendar-Importer", "/best-time.ics"), { agent: "Google-Calendar", kind: "subscribe", path: "/best-time.ics" });
  assert.equal(at("iOS/18.1 (22B83) dataaccessd/1.0", "/best-time.ics").agent, "Apple-Calendar");
  assert.equal(at("Feedly/1.0 (+http://www.feedly.com/fetcher.html; 3 subscribers)", "/feeds/athens.xml").agent, "Feedly");
  assert.equal(at("Feedly/1.0", "/data/feed.xml").kind, "subscribe");
  assert.equal(at("Feedly/1.0", "/alternatives/x.html"), null);
  assert.equal(at(CHROME, "/feed.xml"), null);
  assert.equal(at("ClaudeBot/1.0", "/feed.xml").kind, "fetch");
  assert.deepEqual(at("openai-mcp/1.0.0", "/mcp", "POST"), { agent: "openai-mcp", kind: "mcp", path: "/mcp" });
  assert.equal(at("claude-code/2.0", "/mcp", "POST").agent, "Claude");
  assert.equal(at("python-httpx/0.27", "/mcp", "POST").agent, "python");
  assert.equal(at(null, "/mcp", "POST").agent, "other");
  assert.equal(at("node", "/mcp"), null);
  assert.ok(!config.excludedPath.includes("/*.xml"));
});
test("inCidr", () => {
  assert.equal(inCidr("13.65.138.115", "13.65.138.112/28"), true);
  assert.equal(inCidr("13.65.138.128", "13.65.138.112/28"), false);
  assert.equal(inCidr("1.2.3.4", "1.2.3.4/32"), true);
  assert.equal(inCidr("2001:db8::1", "13.65.138.112/28"), false);
});
test("config excludes assets but not txt", () => {
  assert.equal(config.path, "/*");
  assert.ok(!config.excludedPath.some((p) => p.includes("txt")));
});

test("handler returns undefined and never throws", async () => {
  const real = globalThis.fetch;
  const calls = [];
  const req = (ua) => new Request(U, { headers: { "user-agent": ua } });
  try {
    for (const mode of ["ok", "reject"]) {
      globalThis.fetch = async (url, opts) => {
        calls.push(String(url));
        if (mode === "reject") throw new Error("boom");
        return url.endsWith(".json") ? { json: async () => ({ prefixes: [{ ipv4Prefix: "13.65.138.112/28" }] }) } : { status: 204 };
      };
      const pending = [];
      const ctx = { ip: "13.65.138.115", waitUntil: (p) => pending.push(p) };
      assert.equal(await handler(req("ChatGPT-User"), ctx), undefined);
      assert.equal(pending.length, 1);
      await Promise.all(pending); // must not reject
      assert.equal(await handler(req(CHROME), ctx), undefined);
      assert.equal(pending.length, 1); // human: nothing queued
      assert.equal(await handler(req("CCBot"), { ip: "1.1.1.1" }), undefined); // no waitUntil fallback
    }
    assert.ok(calls.some((c) => c.includes("ns_agent_hit")));
    assert.equal(await handler({ headers: null }, {}), undefined); // malformed request
  } finally { globalThis.fetch = real; }
});

// --- article view counts (C6) ---
const NAVH = { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
async function views(path, { referer, headers = {}, ua = CHROME, method = "GET", ctx = true, host = "https://nomadswipe.com" } = {}) {
  const real = globalThis.fetch, sent = [], pending = [];
  globalThis.fetch = async (url, opts) => { sent.push({ url: String(url), body: JSON.parse(opts.body) }); return { status: 204 }; };
  try {
    const h = { "user-agent": ua, ...NAVH, ...headers };
    if (referer) h.referer = referer;
    assert.equal(await handler(new Request(host + path, { method, headers: h }), ctx ? { waitUntil: (p) => pending.push(p) } : {}), undefined);
    await Promise.all(pending);
    return sent.filter((s) => s.url.endsWith("/rpc/ns_count")).map((s) => s.body);
  } finally { globalThis.fetch = real; }
}

test("view slug and source mapping", async () => {
  const one = async (path, referer, what, slug, extra) => assert.deepEqual((await views(path, { referer, ...extra })).filter((r) => !r.p_what.startsWith("se-")), [{ p_slug: slug, p_what: what, p_device: "windows" }], path + " " + referer);
  await one("/alternatives/x-y.html", "https://gemini.google.com/", "view-ai", "x-y");
  await one("/alternatives/x-y.html", "https://www.perplexity.ai/search?q=a", "view-ai", "x-y");
  await one("/alternatives/x-y.html?utm_source=chatgpt.com", "https://example.org/", "view-ai", "x-y");
  await one("/alternatives/x-y.html?utm_source=chatgpt.com", undefined, "view-ai", "x-y"); // C6: AI utm_source beats a missing Referer
  await one("/alternatives/x-y.html?utm_source=newsletter", undefined, "view-direct", "x-y"); // no Referer, no AI utm_source: still direct
  await one("/alternatives/x-y.html", "https://www.google.com/", "view-search", "x-y");
  await one("/alternatives/x-y.html", "https://www.google.co.uk/", "view-search", "x-y");
  await one("/alternatives/x-y.html", "https://duckduckgo.com/", "view-search", "x-y");
  await one("/alternatives/x-y.html", "android-app://com.google.android.googlequicksearchbox/", "view-search", "x-y");
  await one("/alternatives/x-y.html", "https://www.nomadswipe.com/alternatives/", "view-internal", "x-y");
  await one("/alternatives/x-y.html", undefined, "view-direct", "x-y");
  await one("/alternatives/x-y.html", "https://evilbing.com/", "view-other", "x-y");
  await one("/alternatives/x-y.html", "https://reddit.com/r/travel", "view-other", "x-y");
  await one("/alternatives/", "https://google.com/", "view-search", "alternatives-hub");
  await one("/alternatives/index.html", "https://google.com/", "view-search", "alternatives-hub");
  await one("/", undefined, "view-direct", "home");
  await one("/get", "https://google.com/", "view-search", "get");
  await one("/get.html", undefined, "view-direct", "get");
  await one("/iphone.html", undefined, "view-direct", "iphone");
  await one("/discover?utm_source=nomadswipe.com", "https://nomadswipe.com/", "view-internal", "discover"); // the web deck (B0f85e7)
  await one("/swiper", undefined, "view-direct", "swiper");
  await one("/alternatives/x-y.html", undefined, "view-direct", "x-y", { ctx: false }); // no waitUntil: still counted
});

test("tool pages, partner pages and shared trips count; a sent link counts as share", async () => {
  const one = async (path, referer, what, slug) => assert.deepEqual((await views(path, { referer })).filter((r) => !r.p_what.startsWith("se-")), [{ p_slug: slug, p_what: what, p_device: "windows" }], path);
  await one("/passport-validity.html", "https://www.google.com/", "view-search", "passport-validity");
  await one("/passport-validity.html?from=US&utm_source=share_sheet", undefined, "view-share", "passport-validity");
  await one("/tourist-tax.html?utm_source=share_sheet", "https://l.instagram.com/", "view-share", "tourist-tax");
  await one("/pt/validade-do-passaporte.html", undefined, "view-direct", "pt-validade-do-passaporte");
  await one("/for-guides.html", "https://nomadswipe.com/support.html", "view-internal", "for-guides");
  await one("/travel-diary?city=rome&utm_source=nomadswipe.com&utm_medium=city&utm_campaign=city-diary", "https://nomadswipe.com/alternatives/rome-2-day-itinerary.html", "view-internal", "travel-diary");
  await one("/t/BgM5U0GUM2PG?utm_source=share_sheet", undefined, "view-share", "share-trip");
  await one("/t/BgM5U0GUM2PG", undefined, "view-direct", "share-trip");
  for (const p of ["/t/", "/t/a/b", "/passport-validity", "/nope.html", "/pt/nope.html", "/constructor.html"]) assert.deepEqual(await views(p), [], p);
});

test("private link codes are never logged, and an opted-out reader is not logged as a referral", async () => {
  for (const [p, want] of [["/t/BgM5U0GUM2PG", "/t/"], ["/pt/t/BgM5U0GUM2PG", "/pt/t/"], ["/m/AB12CD", "/m/"], ["/t/", "/t/"], ["/tourist-tax.html", "/tourist-tax.html"]])
    assert.equal(classify("ChatGPT-User", null, "https://nomadswipe.com" + p + "?join=x").path, want);
  const sent = [], real = globalThis.fetch;
  globalThis.fetch = async (url, o) => { sent.push(String(url)); return new Response("null"); };
  try {
    for (const extra of [{}, { "sec-gpc": "1" }]) {
      sent.length = 0;
      await handler(new Request(U, { headers: { "user-agent": CHROME, referer: "https://chatgpt.com/", ...extra } }), {});
      assert.equal(sent.filter((x) => x.endsWith("/ns_agent_hit")).length, extra["sec-gpc"] ? 0 : 1);
    }
  } finally { globalThis.fetch = real; }
});

test("every counted page exists", async () => {
  const src = await readFile(new URL("../edge-functions/agent-log.js", import.meta.url), "utf8");
  const pages = [...src.match(/const PAGES = new Set\(([\s\S]*?)\.split/)[1].matchAll(/"([^"]+)"/g)].flatMap((m) => m[1].trim().split(" "));
  assert.ok(pages.length > 30);
  for (const p of pages) await access(new URL(`../../${p}.html`, import.meta.url));
});

test("a search visit also counts its engine; other visits do not (B568730)", async () => {
  const kinds = async (referer) => (await views("/alternatives/x-y.html", { referer })).map((r) => r.p_what);
  for (const [ref, se] of [["https://www.google.co.uk/", "se-google"], ["android-app://com.google.android.googlequicksearchbox/", "se-google"], ["https://www.bing.com/", "se-bing"], ["https://duckduckgo.com/", "se-ddg"], ["https://yandex.ru/", "se-other"]])
    assert.deepEqual(await kinds(ref), ["view-search", se], ref);
  for (const ref of [undefined, "https://gemini.google.com/", "https://example.org/", "https://nomadswipe.com/"]) assert.equal((await kinds(ref)).length, 1, String(ref));
});

test("folder pages count under one slug with or without index.html (B02a5d2)", async () => {
  for (const [p, slug] of [["/pt/", "pt"], ["/pt/index.html", "pt"], ["/data/", "data"], ["/data/charts/", "data-charts"], ["/es/data/puentes-2027.html", "es-data-puentes-2027"], ["/press.html", "press"]])
    assert.deepEqual((await views(p)).map((r) => r.p_slug), [slug], p);
});

test("extension-less article path is not a view", async () => {
  for (const p of ["/alternatives/x-y", "/alternatives/index", "/alternatives/x_y.html", "/alternatives/a/b.html", "/go/play/early/x-y", "/api/ios-waitlist", "/privacypolicy.html"])
    assert.deepEqual(await views(p, { referer: "https://google.com/" }), [], p);
});

test("a human request with no agent match still counts a view", async () => {
  const real = globalThis.fetch, sent = [];
  globalThis.fetch = async (url, opts) => { sent.push(String(url)); return { status: 204 }; };
  try {
    assert.equal(classify(CHROME, "https://google.com/", U), null);
    const pending = [];
    await handler(new Request(U, { headers: { "user-agent": CHROME, referer: "https://google.com/", ...NAVH } }), { waitUntil: (p) => pending.push(p) });
    await Promise.all(pending);
    assert.deepEqual(sent.map((s) => s.split("/rpc/")[1]), ["ns_count", "ns_count"]); // the view and its search engine
  } finally { globalThis.fetch = real; }
});

test("views are not counted for bots, prefetch, non-navigation, GPC or DNT; agents still log", async () => {
  assert.deepEqual(await views("/alternatives/x.html", { ua: "Googlebot/2.1 (+http://www.google.com/bot.html)" }), []);
  assert.deepEqual(await views("/alternatives/x.html", { ua: "short" }), []);
  for (const headers of [{ purpose: "prefetch" }, { "sec-purpose": "prefetch" }, { "sec-fetch-mode": "cors" }, { "sec-fetch-dest": "iframe" }, { "sec-gpc": "1" }, { dnt: "1" }])
    assert.deepEqual(await views("/alternatives/x.html", { headers }), [], JSON.stringify(headers));
  assert.deepEqual(await views("/alternatives/x.html", { method: "HEAD" }), []);
  // agent referral on a navigation: logged as agent hit AND counted as an ai view
  const real = globalThis.fetch, sent = [], pending = [];
  globalThis.fetch = async (url) => { sent.push(String(url)); return { status: 204 }; };
  try {
    await handler(new Request(U, { headers: { "user-agent": CHROME, referer: "https://perplexity.ai/", ...NAVH } }), { waitUntil: (p) => pending.push(p) });
    await Promise.all(pending);
    assert.deepEqual(sent.map((s) => s.split("/rpc/")[1]).sort(), ["ns_agent_hit", "ns_count"]);
  } finally { globalThis.fetch = real; }
});

test("human beacon: counted once per valid same-origin POST, 204, opt-outs and junk skipped", async () => {
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async (u, o) => { calls.push(JSON.parse(o.body)); return new Response("{}"); };
  try {
    const post = async (p, extra = {}) => {
      const pending = [];
      const r = await handler(new Request("https://nomadswipe.com/ns/human?p=" + encodeURIComponent(p), { method: "POST", headers: { "user-agent": CHROME, "sec-fetch-site": "same-origin", ...extra } }), { waitUntil: (x) => pending.push(x) });
      await Promise.all(pending);
      return r.status;
    };
    assert.equal(await post("/alternatives/x.html"), 204);
    assert.deepEqual(calls, [{ p_slug: "x", p_what: "human", p_device: "windows" }]);
    await post("/alternatives/x.html", { "sec-gpc": "1" });
    await post("/alternatives/x.html", { "sec-fetch-site": "cross-site" });
    await post("/nope");
    assert.equal(calls.length, 1);
    // the clean URL is a counted view only with its campaign, and so is its beacon
    await post("/travel-diary");
    await post("/travel-diary?utm_campaign=city-diary");
    assert.deepEqual(calls.slice(1), [{ p_slug: "travel-diary", p_what: "human", p_device: "windows" }]);
  } finally { globalThis.fetch = real; }
});

// runs the beacon block of cta.js itself: deleting it fails here
test("cta.js beacon: one POST on the first scroll or pointer, path only; none under GPC, DNT or automation", async () => {
  const js = (await readFile(new URL("../../static/ns/cta.js", import.meta.url), "utf8")).replaceAll("\r\n", "\n");
  const block = js.match(/  if \(navigator\.sendBeacon[\s\S]*?\n  }\n/)?.[0];
  assert.ok(block, "beacon block missing from cta.js");
  const run = (nav = {}, search = "?q=private") => {
    const on = {}, sent = [];
    const navigator = { sendBeacon: (u) => sent.push(u), ...nav };
    new Function("navigator", "location", "addEventListener", "removeEventListener", block)(navigator, { pathname: "/a.html", search }, (n, f) => (on[n] = f), (n) => delete on[n]);
    const fire = () => on.scroll?.();
    fire(); fire();
    return sent;
  };
  assert.deepEqual(run(), ["/ns/human?p=%2Fa.html"]);
  assert.deepEqual(run({}, "?utm_campaign=city-diary"), ["/ns/human?p=" + encodeURIComponent("/a.html?utm_campaign=city-diary")]);
  for (const nav of [{ globalPrivacyControl: true }, { doNotTrack: "1" }, { webdriver: true }]) assert.deepEqual(run(nav), []);
});
