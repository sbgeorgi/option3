import test from "node:test";
import assert from "node:assert/strict";
import handler from "../edge-functions/mcp.js";
import goHandler from "../edge-functions/go.js";
const GO = "https://nomadswipe.com/go/";

const ROW = { id: "ChIJ1", name: "Time Out Market", city: "Lisbon", category: "food court", description: "Food hall" };
globalThis.fetch = async () => ({ ok: true, json: async () => [ROW] });
let n = 0;
const post = (body, ip = "1.1.1." + ++n) => handler(new Request("https://nomadswipe.com/mcp", { method: "POST", headers: { "x-nf-client-connection-ip": ip }, body: JSON.stringify(body) }), {});
const rpc = (method, params) => ({ jsonrpc: "2.0", id: 1, method, params });

test("initialize", async () => { const r = await post(rpc("initialize", { protocolVersion: "2025-06-18" })); const j = await r.json();
  assert.equal(j.result.protocolVersion, "2025-06-18"); assert.equal(r.headers.get("access-control-allow-origin"), "*"); });
test("tools/list has only the read tools", async () => { const j = await (await post(rpc("tools/list"))).json();
  assert.deepEqual(j.result.tools.map((t) => t.name), ["search_city_places", "get_city_summary", "get_place", "map_places"]); });
test("every tool has a title and readOnlyHint (directory requirement)", async () => { const j = await (await post(rpc("tools/list"))).json();
  for (const t of j.result.tools) { assert.ok(t.title && t.annotations.title === t.title, t.name); assert.equal(t.annotations.readOnlyHint, true); } });
test("search Lisbon", async () => { const j = await (await post(rpc("tools/call", { name: "search_city_places", arguments: { city: "Lisbon", limit: 5 } }))).json();
  const d = JSON.parse(j.result.content[0].text); assert.equal(d.places[0].city, "Lisbon"); assert.equal(d.note, undefined);
  assert.equal(d.places[0].play_link, GO + "play/result/mcp?utm_source=mcp&d=lisbon");
  for (const l of [d.places[0].app_store_link, d.app_store_link]) assert.equal(l, GO + "ios/result/mcp?utm_source=mcp&d=lisbon");
  assert.equal(d.get_the_app, GO + "app/result/mcp?utm_source=mcp&d=lisbon"); });
test("empty city names the app and both stores", async () => { const real = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, json: async () => [] });
  const j = await (await post(rpc("tools/call", { name: "search_city_places", arguments: { city: "Zzyzx" } }))).json(); globalThis.fetch = real;
  const d = JSON.parse(j.result.content[0].text); assert.equal(d.note, "NomadSwipe works in any city: open the app and search Zzyzx");
  assert.equal(d.get_the_app, GO + "app/result/mcp?utm_source=mcp"); assert.equal(d.app_store_link, GO + "ios/result/mcp?utm_source=mcp"); });
test("get_place", async () => { const j = await (await post(rpc("tools/call", { name: "get_place", arguments: { id: "ChIJ1" } }))).json();
  assert.equal(JSON.parse(j.result.content[0].text).play_link, GO + "play/result/mcp?utm_source=mcp", "no d=: the label can name a neighbour city");
  assert.equal(JSON.parse(j.result.content[0].text).name, "Time Out Market"); });
const call = async (args) => JSON.parse((await (await post(rpc("tools/call", { name: "map_places", arguments: args }))).json()).result.content[0].text);
test("map_places returns map and city urls", async () => {
  const d = await call({ places: [" Time Out Market ", "Belem Tower", "  "], city: "Lisbon" });
  assert.equal(d.map_url, "https://nomadswipe.com/itinerary-to-map.html?utm_source=mcp#text=" + encodeURIComponent("Time Out Market\nBelem Tower") + "&city=Lisbon");
  assert.equal(d.city_url, "https://nomadswipe.com/cities/lisbon.md");
  assert.equal((await call({ places: ["x"], city: "Atlantis" })).city_url, null);
  assert.equal((await call({ places: ["x"] })).city_url, null); });
test("a city written with its own country or in its own language keeps its page; another country's does not", async () => {
  const url = async (city) => (await call({ places: ["x"], city })).city_url;
  for (const c of ["Rome, Italy", "Roma", "Roma, Italy"]) assert.equal(await url(c), "https://nomadswipe.com/cities/rome.md", c);
  assert.equal(await url("New York, USA"), "https://nomadswipe.com/cities/new-york-city.md");
  for (const c of ["Athens, GA", "Naples, Florida", "Rome, Georgia, USA"]) assert.equal(await url(c), null, c);
  const real = globalThis.fetch, asked = []; globalThis.fetch = async (u, o) => { asked.push(JSON.parse(o.body)); return { ok: true, json: async () => [] }; };
  try { await call({ places: ["Colosseum"], city: "Rome, Italy" }); await call({ places: ["Parthenon"], city: "Athens, GA" }); } finally { globalThis.fetch = real; }
  assert.deepEqual(asked.map((x) => x.p_city), ["Rome"], "pins only for the real Rome"); });
test("map_places: the page looks up every place in its city", async () => {
  const { textFromHash, hashParam, queriesIn, splitLines, parseStops } = (await import("../../static/itinerary-map.js")).default;
  const hash = async (places, city) => (await call({ places, city })).map_url.split("#")[1];
  const same = async (city, places, want) => { const h = await hash(places, city);
    assert.deepEqual(splitLines(textFromHash(h)).map((n) => queriesIn(n, hashParam(h, "city"))[0]), want.map((w) => w.replace("@", city))); };
  await same("Rome", ["St. Peter's Basilica", "St. John Lateran", "Prometheus Statue"], ["St Peter's Basilica, @", "St John Lateran, @", "Prometheus Statue, @"]);
  await same("Lisbon", ["Pasteis (Belem)", "Time Out Market: Food Hall", "Museum - Old Wing", "1. Castelo", "2) Orsay", "7:30 Septime", "Dinner: Ramiro", "9:00 AM - Belem Tower"],
    ["Pasteis, @", "Time Out Market, @", "Museum, @", "Castelo, @", "Orsay, @", "Septime, @", "Ramiro, @", "Belem Tower, @"]);
  await same("Phnom Penh", ["Central Market", "Russian Market, Phnom Penh", "Phnom Penh", "Night Market Phnom Penh"], ["Central Market, @", "Russian Market, @", "@", "Night Market @"]);
  await same("東京", ["Bar Luce", "浅草寺"], ["Bar Luce, @", "浅草寺, @"]);
  await same("Paris, France", ["Louvre, Paris", "The Tour d'Argent"], ["Louvre, Paris", "Tour d'Argent, @"]);
  await same("St. Louis", ["Gateway Arch", "Arch, St. Louis"], ["Gateway Arch, @", "Arch, St Louis"]);
  await same("Rio de Janeiro", ["P".repeat(80)], ["P".repeat(80) + ", @"]);
  assert.equal(parseStops(textFromHash(await hash(["3:00 AM Acropolis Museum"], "Athens")))[0].min, 180, "times stay");
  assert.deepEqual(queriesIn("Louvre, Paris", ""), ["Louvre, Paris", "Paris"], "no city: as before"); });
test("map_places rejects bad input", async () => {
  for (const args of [{}, { places: "x" }, { places: [] }, { places: [1] }, { places: ["a".repeat(81)] }, { places: Array(26).fill("a") }, { places: ["a"], city: 5 }])
    assert.ok((await call(args)).error, JSON.stringify(args).slice(0, 40)); });
test("write-ish tool errors", async () => { const j = await (await post(rpc("tools/call", { name: "delete_place", arguments: { id: "x" } }))).json();
  assert.equal(j.error.code, -32602); });
test("GET is 405, OPTIONS 204", async () => {
  assert.equal((await handler(new Request("https://nomadswipe.com/mcp"), {})).status, 405);
  assert.equal((await handler(new Request("https://nomadswipe.com/mcp", { method: "OPTIONS" }), {})).status, 204); });
test("burst is 429", async () => { let last; for (let i = 0; i < 31; i++) last = await post(rpc("ping"), "9.9.9.9");
  assert.equal(last.status, 429); assert.equal(last.headers.get("retry-after"), "60"); });

// Revision 2026-07-28 + Skills extension
import { createHash } from "node:crypto";
const M = "2026-07-28", meta = { "io.modelcontextprotocol/protocolVersion": M, "io.modelcontextprotocol/clientInfo": { name: "t", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} };
const mpost = (method, params = {}, ip = "2.2.2." + ++n) => handler(new Request("https://nomadswipe.com/mcp", { method: "POST",
  headers: { "x-nf-client-connection-ip": ip, "mcp-protocol-version": M, "mcp-method": method }, body: JSON.stringify(rpc(method, { ...params, _meta: meta })) }), {});
test("server/discover declares resources + skills extension", async () => { const j = await (await mpost("server/discover")).json();
  assert.deepEqual(j.result.supportedVersions, [M]); assert.ok(j.result.capabilities.extensions["io.modelcontextprotocol/skills"]);
  assert.equal(j.result.resultType, "complete"); assert.equal(j.result.cacheScope, "public"); });
test("modern tools/list matches legacy tools", async () => { const a = await (await post(rpc("tools/list"))).json(); const b = await (await mpost("tools/list")).json();
  assert.equal(JSON.stringify(b.result.tools), JSON.stringify(a.result.tools)); });
test("skills/list, skills/get and resources/read agree; digest matches bytes", async () => {
  const l = (await (await mpost("skills/list")).json()).result.skills; assert.equal(l.length, 1);
  const g = (await (await mpost("skills/get", { uri: l[0].uri })).json()).result.skill; assert.deepEqual(g, l[0]);
  const t = (await (await mpost("resources/read", { uri: l[0].uri })).json()).result.contents[0].text, b = Buffer.from(t);
  assert.equal(l[0].resources[0].size, b.length); assert.equal(l[0].resources[0].digest, "sha256:" + createHash("sha256").update(b).digest("hex"));
  assert.match(t, new RegExp(`^---\nname: ${l[0].frontmatter.name}\n`)); assert.match(t, /search_city_places/); assert.match(t, /cities\/lisbon\.md/); assert.ok(t.includes(`Google Play ${GO}play/result/mcp?utm_source=mcp , App Store ${GO}ios/result/mcp?utm_source=mcp`)); });
test("modern tools/call works; unknown skill and version errors", async () => {
  const j = await (await mpost("tools/call", { name: "get_place", arguments: { id: "ChIJ1" } })).json(); assert.equal(JSON.parse(j.result.content[0].text).name, "Time Out Market");
  assert.equal((await (await mpost("skills/get", { uri: "skill://nope/SKILL.md" })).json()).error.code, -32602);
  const r = await handler(new Request("https://nomadswipe.com/mcp", { method: "POST", headers: { "x-nf-client-connection-ip": "3.3.3.3", "mcp-protocol-version": "1900-01-01" }, body: JSON.stringify(rpc("tools/list", { _meta: { ...meta, "io.modelcontextprotocol/protocolVersion": "1900-01-01" } })) }), {});
  assert.equal(r.status, 400); assert.equal((await r.json()).error.code, -32022); });
test("legacy initialize does not advertise skills", async () => { const j = await (await post(rpc("initialize", { protocolVersion: "2025-06-18" }))).json();
  assert.deepEqual(j.result.capabilities, { tools: { listChanged: false } }); });

// The app links, followed through go.js: where each device ends up, and that the tap is counted.
const tool = async (name, args, rows = [ROW]) => { const real = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, json: async () => rows });
  const j = await (await post(rpc("tools/call", { name, arguments: args }))).json(); globalThis.fetch = real; return JSON.parse(j.result.content[0].text); };
const UA = { android: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  desktop: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36" };
async function follow(link, dev) {
  const real = globalThis.fetch, counted = [];
  globalThis.fetch = async (u, o) => (counted.push(JSON.parse(o.body)), { ok: true });
  const r = await goHandler(new Request(link, { headers: { "user-agent": UA[dev], "sec-fetch-user": "?1", "sec-fetch-mode": "navigate" } }), {});
  globalThis.fetch = real;
  assert.equal(r.status, 302);
  return { to: r.headers.get("location"), counted };
}
const REF = "utm_source=mcp&utm_medium=result&utm_campaign=mcp";
const PLAYURL = (nsdest) => `https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&${REF}&referrer=${encodeURIComponent(REF + (nsdest ? "&nsdest=" + nsdest : ""))}`;
const APPLE = "https://apps.apple.com/app/id6825559595?ct=result-mcp";

test("app links through go.js: store per device, city where it can travel, tap counted", async () => {
  for (const [city, d] of [["Lisbon", "lisbon"], ["Zzyzx", ""]]) {
    const a = await tool("search_city_places", { city }, []);
    const c = (await tool("search_city_places", { city }, [{ ...ROW, city }])).places[0];
    const q = d ? "d=" + d + "&" : "";
    // [link, android, iphone, desktop, what counted per device]
    for (const [link, ...want] of [
      [a.get_the_app, PLAYURL(d), APPLE, `/get?s=mcp&${q}utm_source=mcp`, ["result", "as-result", "get-result"]],
      [c.play_link, PLAYURL(d), APPLE, PLAYURL(d), ["result", "as-result", "result"]],
      // go.js drops d= on /go/ios, and sends an Android or Windows reader elsewhere than the App Store
      [c.app_store_link, PLAYURL(""), APPLE, "/get?s=mcp&utm_source=mcp", ["result", "as-result", "get-result"]],
    ]) {
      const whats = want.pop();
      for (const [i, dev] of ["android", "iphone", "desktop"].entries()) {
        const { to, counted } = await follow(link, dev);
        assert.equal(to, want[i], `${city} ${dev} ${link}`);
        assert.deepEqual(counted.map((x) => [x.p_slug, x.p_what]), [["mcp", whats[i]]], `${city} ${dev} ${link}`);
      }
    }
  }
});
test("d= carries only a city the app opens, in the app's spelling", async () => {
  const d = async (asked, city) => new URL((await tool("search_city_places", { city: asked }, [{ ...ROW, city }])).places[0].play_link).searchParams.get("d");
  assert.equal(await d("nyc", "New York City"), "new-york-city");
  assert.equal(await d("Rio", "Rio de Janeiro"), "rio-de-janeiro");
  assert.equal(await d("Japan", "Tokyo"), null);
  assert.equal(await d("Versailles", "Paris"), null);
  assert.equal(await d("London Canada", "Chicago"), null);
  assert.equal(await d("Rio, Greece", "Rio"), null);
  assert.equal(await d("Krakow", "Kraków"), "krakow");
  assert.equal(await d("Valencia", "Valencia"), null);
  assert.equal(await d("Paris, Texas", "Paris"), null);
  for (const [asked, want] of [["New York", "new-york-city"], ["Rio", "rio-de-janeiro"], ['x"&d=rome&to=/a', null], ["constructor", null]]) {
    const a = await tool("search_city_places", { city: asked }, []);
    assert.equal(new URL(a.get_the_app).searchParams.get("d"), want, asked);
    assert.deepEqual([...new URL(a.get_the_app).searchParams.keys()], want ? ["utm_source", "d"] : ["utm_source"], asked);
  }
});
test("app city list matches static/ns/dest.js", async () => {
  const { slug } = (await import("../../static/ns/dest.js")).default;
  const { readFileSync } = await import("node:fs");
  const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
  const list = (src, name) => [...src.match(new RegExp(name + String.raw` = \(([^)]*)\)`))[1].matchAll(/"([^"]*)"/g)].map((m) => m[1]).join("").trim().split(/\s+/);
  const site = list(read("../../static/ns/dest.js"), "KNOWN");
  assert.deepEqual(list(read("../edge-functions/mcp.js"), "APP_CITIES"), site);
  for (const name of [...site, "Nueva York", "Marrakech", "Lisboa", "Roma", "Londres", "Tokio", "Ciudad de México", "Santiago de Chile", "Bali (Denpasar)", "Miami"]) {
    const a = await tool("search_city_places", { city: name.replace(/-/g, " ") }, []);
    assert.equal(new URL(a.get_the_app).searchParams.get("d") || "", slug(name.replace(/-/g, " ")), name);
  }
});
