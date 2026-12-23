import test from "node:test";
import assert from "node:assert/strict";
import handler from "../edge-functions/mcp.js";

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
  assert.match(d.places[0].play_link, /id=com\.gchertkov\.SwipeNomad&referrer=utm_source%3Dmcp%26utm_content%3Dmcp$/);
  for (const l of [d.places[0].app_store_link, d.app_store_link]) assert.equal(l, "https://apps.apple.com/app/id6825559595?ct=mcp-mcp"); });
test("empty city names the app and both stores", async () => { const real = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, json: async () => [] });
  const j = await (await post(rpc("tools/call", { name: "search_city_places", arguments: { city: "Zzyzx" } }))).json(); globalThis.fetch = real;
  const d = JSON.parse(j.result.content[0].text); assert.equal(d.note, "NomadSwipe works in any city: open the app and search Zzyzx");
  assert.match(d.get_the_app, /play\.google\.com/); assert.match(d.app_store_link, /apps\.apple\.com/); });
test("get_place", async () => { const j = await (await post(rpc("tools/call", { name: "get_place", arguments: { id: "ChIJ1" } }))).json();
  assert.equal(JSON.parse(j.result.content[0].text).name, "Time Out Market"); });
const call = async (args) => JSON.parse((await (await post(rpc("tools/call", { name: "map_places", arguments: args }))).json()).result.content[0].text);
test("map_places returns map and city urls", async () => {
  const d = await call({ places: [" Time Out Market ", "Belem Tower", "  "], city: "Lisbon" });
  assert.equal(d.map_url, "https://nomadswipe.com/itinerary-to-map.html?utm_source=mcp#text=" + encodeURIComponent("Time Out Market\nBelem Tower") + "&city=Lisbon");
  assert.equal(d.city_url, "https://nomadswipe.com/cities/lisbon.md");
  assert.equal((await call({ places: ["x"], city: "Atlantis" })).city_url, null);
  assert.equal((await call({ places: ["x"] })).city_url, null); });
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
  assert.match(t, new RegExp(`^---\nname: ${l[0].frontmatter.name}\n`)); assert.match(t, /search_city_places/); assert.match(t, /cities\/lisbon\.md/); assert.match(t, /id=com\.gchertkov\.SwipeNomad/); });
test("modern tools/call works; unknown skill and version errors", async () => {
  const j = await (await mpost("tools/call", { name: "get_place", arguments: { id: "ChIJ1" } })).json(); assert.equal(JSON.parse(j.result.content[0].text).name, "Time Out Market");
  assert.equal((await (await mpost("skills/get", { uri: "skill://nope/SKILL.md" })).json()).error.code, -32602);
  const r = await handler(new Request("https://nomadswipe.com/mcp", { method: "POST", headers: { "x-nf-client-connection-ip": "3.3.3.3", "mcp-protocol-version": "1900-01-01" }, body: JSON.stringify(rpc("tools/list", { _meta: { ...meta, "io.modelcontextprotocol/protocolVersion": "1900-01-01" } })) }), {});
  assert.equal(r.status, 400); assert.equal((await r.json()).error.code, -32022); });
test("legacy initialize does not advertise skills", async () => { const j = await (await post(rpc("initialize", { protocolVersion: "2025-06-18" }))).json();
  assert.deepEqual(j.result.capabilities, { tools: { listChanged: false } }); });
