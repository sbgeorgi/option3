// Public read-only MCP server (Streamable HTTP, JSON-RPC over POST) for NomadSwipe place cards. Bc18b16.
// Data: two anon-callable RPCs (sql/mcp-public-places.sql). Anon key is public by design.
const RPC = "https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/";
const KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU";
const PLAY = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&referrer=utm_source%3Dmcp%26utm_content%3Dmcp";
const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const LIMIT = 30, WINDOW = 60000, hits = new Map(); // shortcut: per-isolate counter, not global; upgrade to a shared store if abused
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, accept, mcp-protocol-version, mcp-session-id", "Access-Control-Max-Age": "86400" };
const TOOLS = [
  { name: "search_city_places", title: "Search city places", description: "Search NomadSwipe city decks for places (restaurants, sights, bars) in a city. Read-only.",
    annotations: { title: "Search city places", readOnlyHint: true },
    inputSchema: { type: "object", properties: { city: { type: "string", description: "City name, e.g. Lisbon" },
      query: { type: "string", description: "Optional text to match in name, category or description" },
      limit: { type: "integer", minimum: 1, maximum: 20, description: "Max results, default 10" } }, required: ["city"] } },
  { name: "get_place", title: "Get place card", description: "Get one NomadSwipe place card by id (an id returned by search_city_places). Read-only.",
    annotations: { title: "Get place card", readOnlyHint: true },
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
];

// photo_url is omitted on purpose: card images are third-party scraped URLs, not NomadSwipe-owned public assets.
const card = (r) => ({ id: r.id, name: r.name, city: r.city, category: r.category, description: r.description, play_link: PLAY });
const rpc = async (fn, body) => {
  const r = await fetch(RPC + fn, { method: "POST", signal: AbortSignal.timeout(5000),
    headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("upstream " + r.status);
  return r.json();
};
const reply = (id, result, error, status = 200, extra = {}) =>
  new Response(JSON.stringify(error ? { jsonrpc: "2.0", id, error: { code: error[0], message: error[1] } } : { jsonrpc: "2.0", id, result }),
    { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store", ...extra } });
const text = (obj, isError) => ({ content: [{ type: "text", text: JSON.stringify(obj) }], isError: !!isError });

async function call(name, a) {
  if (name === "search_city_places") {
    const city = typeof a.city === "string" ? a.city.trim().slice(0, 80) : "";
    if (!city) return text({ error: "city is required" }, true);
    const q = typeof a.query === "string" ? a.query.slice(0, 80) : null;
    const limit = Math.min(Math.max(parseInt(a.limit, 10) || 10, 1), 20);
    const rows = await rpc("mcp_search_city_places", { p_city: city, p_query: q, p_limit: limit });
    return text({ city, count: rows.length, places: rows.map(card), get_the_app: PLAY });
  }
  if (name === "get_place") {
    const id = typeof a.id === "string" ? a.id.slice(0, 200) : "";
    if (!id) return text({ error: "id is required" }, true);
    const rows = await rpc("mcp_get_place", { p_id: id });
    return rows.length ? text(card(rows[0])) : text({ error: "place not found" }, true);
  }
  return null;
}

export default async (request, context) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (request.method !== "POST") return new Response("", { status: 405, headers: { ...CORS, Allow: "POST, OPTIONS" } }); // no SSE stream
  const ip = request.headers.get("x-nf-client-connection-ip") || context?.ip || "unknown", now = Date.now();
  const h = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  if (h.length >= LIMIT) { hits.set(ip, h); return reply(null, null, [-32000, "Too many requests. Please wait a minute."], 429, { "Retry-After": "60" }); }
  h.push(now); hits.set(ip, h);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW)) hits.delete(k);

  let msg;
  try { const raw = await request.text(); if (raw.length > 20000) return reply(null, null, [-32600, "Request body is too large."], 413); msg = JSON.parse(raw); }
  catch { return reply(null, null, [-32700, "Parse error."], 400); }
  if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string")
    return reply(null, null, [-32600, "Send one JSON-RPC 2.0 request object."], 400);
  if (msg.id === undefined) return new Response(null, { status: 202, headers: CORS }); // notification
  const id = msg.id;
  if (typeof id !== "string" && !Number.isFinite(id)) return reply(null, null, [-32600, "Invalid request id."], 400);
  const p = msg.params && typeof msg.params === "object" ? msg.params : {};
  try {
    switch (msg.method) {
      case "initialize": return reply(id, { protocolVersion: VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : VERSIONS[0],
        capabilities: { tools: { listChanged: false } }, serverInfo: { name: "nomadswipe", version: "1.0.0" },
        instructions: "Read-only search of NomadSwipe city place cards. Docs: https://nomadswipe.com/mcp-docs.html" });
      case "ping": return reply(id, {});
      case "tools/list": return reply(id, { tools: TOOLS });
      case "tools/call": {
        const out = await call(String(p.name), p.arguments && typeof p.arguments === "object" ? p.arguments : {});
        return out ? reply(id, out) : reply(id, null, [-32602, "Unknown tool."]);
      }
      default: return reply(id, null, [-32601, "Method not found."]);
    }
  } catch { return reply(id, text({ error: "Place data is temporarily unavailable." }, true)); }
};

export const config = { path: "/mcp", onError: "bypass" };
