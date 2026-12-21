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
test("tools/list has only the 3 read tools", async () => { const j = await (await post(rpc("tools/list"))).json();
  assert.deepEqual(j.result.tools.map((t) => t.name), ["search_city_places", "get_place", "map_places"]); });
test("search Lisbon", async () => { const j = await (await post(rpc("tools/call", { name: "search_city_places", arguments: { city: "Lisbon", limit: 5 } }))).json();
  const d = JSON.parse(j.result.content[0].text); assert.equal(d.places[0].city, "Lisbon");
  assert.match(d.places[0].play_link, /id=com\.gchertkov\.SwipeNomad&referrer=utm_source%3Dmcp%26utm_content%3Dmcp$/); });
test("get_place", async () => { const j = await (await post(rpc("tools/call", { name: "get_place", arguments: { id: "ChIJ1" } }))).json();
  assert.equal(JSON.parse(j.result.content[0].text).name, "Time Out Market"); });
const call = async (args) => JSON.parse((await (await post(rpc("tools/call", { name: "map_places", arguments: args }))).json()).result.content[0].text);
test("map_places returns map and city urls", async () => {
  const d = await call({ places: [" Time Out Market ", "Belem Tower", "  "], city: "Lisbon" });
  assert.equal(d.map_url, "https://nomadswipe.com/itinerary-to-map.html?utm_source=mcp#text=" + encodeURIComponent("Time Out Market\nBelem Tower\nLisbon"));
  assert.equal(d.city_url, "https://nomadswipe.com/cities/lisbon.md");
  assert.equal((await call({ places: ["x"], city: "Atlantis" })).city_url, null);
  assert.equal((await call({ places: ["x"] })).city_url, null); });
test("map_places rejects bad input", async () => {
  for (const args of [{}, { places: "x" }, { places: [] }, { places: [1] }, { places: ["a".repeat(121)] }, { places: Array(26).fill("a") }, { places: ["a"], city: 5 }])
    assert.ok((await call(args)).error, JSON.stringify(args).slice(0, 40)); });
test("write-ish tool errors", async () => { const j = await (await post(rpc("tools/call", { name: "delete_place", arguments: { id: "x" } }))).json();
  assert.equal(j.error.code, -32602); });
test("GET is 405, OPTIONS 204", async () => {
  assert.equal((await handler(new Request("https://nomadswipe.com/mcp"), {})).status, 405);
  assert.equal((await handler(new Request("https://nomadswipe.com/mcp", { method: "OPTIONS" }), {})).status, 204); });
test("burst is 429", async () => { let last; for (let i = 0; i < 31; i++) last = await post(rpc("ping"), "9.9.9.9");
  assert.equal(last.status, 429); assert.equal(last.headers.get("retry-after"), "60"); });
