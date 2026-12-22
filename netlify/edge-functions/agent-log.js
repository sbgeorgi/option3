// Logs AI-agent fetches/referrals to Supabase (aggregates only, no IPs stored). Never alters or delays the response.
const RPC = "https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/ns_agent_hit";
const KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU"; // public by design
import { device, isHuman, optedOut, prefetched, count, later } from "../lib/ns-count.js";
const BOTS = ["ChatGPT-User", "OAI-SearchBot", "GPTBot", "PerplexityBot", "Perplexity-User", "Claude-User", "Claude-SearchBot", "ClaudeBot", "DuckAssistBot", "MistralAI-User", "meta-externalagent", "Amazonbot", "Google-CloudVertexBot", "Bytespider", "CCBot"];
const REFS = ["chatgpt.com", "chat.openai.com", "perplexity.ai", "claude.ai", "gemini.google.com", "copilot.microsoft.com"];
// Calendar apps and feed readers, counted by family on the .ics files and feeds only; MCP clients on POST /mcp only (Baa05a2).
const READERS = [["Google-Calendar", /Google-Calendar-Importer/i], ["Apple-Calendar", /dataaccessd|CalendarAgent/i], ["Outlook", /Outlook|Microsoft\.Exchange/i], ["Feedly", /feedly/i], ["Inoreader", /inoreader/i], ["NetNewsWire", /NetNewsWire/i], ["Feedbin", /feedbin/i], ["NewsBlur", /NewsBlur/i], ["Thunderbird", /Thunderbird/i]];
const MCP = [["openai-mcp", /openai-mcp/i], ["Claude-User", /Claude-User/], ["Claude", /claude/i], ["python", /python|httpx/i], ["node", /node|undici/i]];
const family = (list, ua) => list.find(([, r]) => r.test(ua || ""))?.[0];
const OAI = "https://openai.com/", PPX = "https://www.perplexity.ai/", ANT = "https://claude.com/crawling/bots.json";
const RANGE_URL = { "ChatGPT-User": OAI + "chatgpt-user.json", "OAI-SearchBot": OAI + "searchbot.json", GPTBot: OAI + "gptbot.json", PerplexityBot: PPX + "perplexitybot.json", "Perplexity-User": PPX + "perplexity-user.json", "Claude-User": ANT, "Claude-SearchBot": ANT, ClaudeBot: ANT };

export function classify(ua, referer, url, method = "GET") {
  const u = new URL(url), path = u.pathname.replace(/^((\/[a-z]{2})?\/[tm]\/).+/, "$1").slice(0, 200); // a trip token or match code is a private link: never logged
  if (path === "/mcp" && method === "POST") return { agent: family(MCP, ua) || "other", kind: "mcp", path };
  const bot = BOTS.find((b) => (ua || "").includes(b));
  if (bot) return { agent: bot, kind: "fetch", path };
  const reader = /\.ics$|\/feed\.xml$|^\/feeds\/[^/]+\.xml$/.test(path) && family(READERS, ua);
  if (reader) return { agent: reader, kind: "subscribe", path };
  let host = "";
  try { host = new URL(referer).hostname; } catch {}
  for (const h of [host, u.searchParams.get("utm_source") || ""]) {
    const agent = h.toLowerCase().replace(/^www\./, "");
    if (REFS.includes(agent)) return { agent, kind: "referral", path };
  }
  return null;
}

// shortcut: IPv6 bot addresses count as unverified, upgrade if vendors move to v6.
export function inCidr(ip, cidr) {
  const num = (s) => { const p = s.split("."); return p.length === 4 && p.every((x) => /^\d{1,3}$/.test(x) && x < 256) ? p.reduce((a, x) => a * 256 + +x, 0) : NaN; };
  const [net, bits = "32"] = cidr.split("/"), a = num((ip || "").replace(/^::ffff:/i, "")), n = num(net);
  if (isNaN(a) || isNaN(n)) return false;
  const size = 2 ** (32 - +bits);
  return Math.floor(a / size) === Math.floor(n / size);
}

const ranges = {}; // per-isolate cache of promises, keyed by vendor URL
const load = (url) => ranges[url] ||= fetch(url, { signal: AbortSignal.timeout(2000) })
  .then((r) => r.json()).then((j) => j.prefixes.map((p) => p.ipv4Prefix).filter(Boolean))
  .catch(() => { delete ranges[url]; return null; }); // a failed download is retried on the next hit, not cached

async function send({ agent, kind, path }, ip) {
  try {
    const url = RANGE_URL[agent], list = url && (await load(url));
    const p_verified = list ? list.some((c) => inCidr(ip, c)) : null;
    await fetch(RPC, {
      method: "POST", signal: AbortSignal.timeout(3000),
      headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_agent: agent, p_kind: kind, p_path: path, p_verified }),
    });
  } catch {}
}

// Article view counts (C6): one aggregate row per human page view, no cookie, no IP. Not exported: tests drive it through the handler.
const SEARCH = [/(^|\.)(google|yandex)\.[a-z.]{2,6}$/, /(^|\.)(bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org|search\.brave\.com|startpage\.com|qwant\.com|baidu\.com)$/];
const SLUG = /^[a-z0-9-]{1,80}$/;
// Free tools and partner pages whose views are counted. A new page goes here and in NOT_ARTICLE (nomadswipe-growth/tools/funnel.py); anything else is not counted.
const PAGES = new Set(("carry-on-size country-card currency day-count daylight distance-between-cities email-your-trip esim-data-calculator holidays how-many-days import-google-maps-list itinerary-template itinerary-to-map jet-lag layover packing-list passport-validity plug-and-voltage power-bank-check pto-stretcher schengen-calculator tourist-tax travel-diary trip-app-cost-calculator visa-for-indian-passport "
  + "for-cafes for-colivings for-coworking for-creators for-guides for-hostels for-hosts for-tourism-offices for-travel-agents "
  + "es/calculadora-schengen es/convertidor-de-moneda es/presupuesto-viaje-dolar-tarjeta pt/calculadora-esim pt/calculadora-iof-viagem pt/calculadora-schengen pt/lista-de-mala pt/para-agentes pt/power-bank-aviao pt/preciso-de-visto pt/validade-do-passaporte id/calculadora-esim "
  + "about about/how-we-check account-deletion creators mcp-docs press press/faq press/ideas support venue-codes "
  + "data/charts/index data/city-places data/coworking-spaces-by-city data/index data/long-weekends-2027 data/travel-planning-statistics research/why-people-quit-trip-apps "
  + "es/data/puentes-2027 es/semana-santa-2027 pt/brasileiros-em-portugal pt/carnaval-2027 pt/data/feriados-prolongados-2027 pt/data/travel-planning-statistics pt/imprensa pt/index pt/intercambio pt/suporte").split(" ")); // legal pages stay uncounted
const page = (p) => { const m = p.replace(/\/$/, "/index.html").match(/^\/(.+)\.html$/); return m && PAGES.has(m[1]) ? m[1].replace(/\/index$/, "").replaceAll("/", "-") : null; };
// page URL -> counted slug, shared by views and the human beacon
function slugOf(u) {
  const p = u.pathname, m = p.match(/^\/alternatives\/([a-z0-9-]{1,80})\.html$/);
  return { "/": "home", "/get": "get", "/get.html": "get", "/iphone.html": "iphone", "/discover": "discover", "/swiper": "swiper", "/alternatives/": "alternatives-hub", "/alternatives/index.html": "alternatives-hub" }[p]
    || (m && m[1] !== "index" && SLUG.test(m[1]) ? m[1] : null)
    || (/^\/t\/[^/]+$/.test(p) ? "share-trip" : page(p)) // the trip token itself is never counted
    // a city page's "Plan this city in your browser" link lands on the clean URL: count that arrival under travel-diary (B1987a7)
    || (p === "/travel-diary" && u.searchParams.get("utm_campaign") === "city-diary" ? "travel-diary" : null);
}

// cta.js beacons POST /ns/human?p=<path> once, on the first scroll or pointer. Count only: slug + device class, no id.
async function human(request, context) {
  const h = request.headers, ua = h.get("user-agent"), slug = slugOf(new URL(new URL(request.url).searchParams.get("p") || "/ns/human", request.url));
  if (slug && h.get("sec-fetch-site") === "same-origin" && isHuman(ua) && !optedOut(h)) {
    const job = later(context, count(slug, "human", device(ua)));
    if (job) await job;
  }
  return new Response(null, { status: 204 });
}

function viewOf(h, url, method) {
  if (method !== "GET" || h.get("sec-fetch-mode") !== "navigate" || h.get("sec-fetch-dest") !== "document") return null;
  if (prefetched(h) || !isHuman(h.get("user-agent")) || optedOut(h)) return null;
  const u = new URL(url), slug = slugOf(u);
  if (!slug) return null;
  let host = "";
  try { host = new URL(h.get("referer")).hostname.toLowerCase().replace(/^www\./, ""); } catch {}
  const utm = (u.searchParams.get("utm_source") || "").toLowerCase().replace(/^www\./, "");
  // C6 order, first match wins: AI links often arrive with utm_source and no Referer
  const src = REFS.includes(host) || REFS.includes(utm) ? "ai"
    : utm === "share_sheet" ? "share" // static/share.js: somebody sent this result
    : !host ? "direct"
    : host === u.hostname.toLowerCase().replace(/^www\./, "") ? "internal"
    : SEARCH.some((r) => r.test(host)) || host === "com.google.android.googlequicksearchbox" ? "search" : "other";
  const engine = src !== "search" ? null : /(^|\.)google\./.test(host) ? "se-google" : /(^|\.)bing\.com$/.test(host) ? "se-bing" : /(^|\.)duckduckgo\.com$/.test(host) ? "se-ddg" : "se-other";
  return { slug, what: "view-" + src, engine };
}

export default async (request, context) => {
  try {
    if (request.method === "POST" && new URL(request.url).pathname === "/ns/human") return await human(request, context);
    const ua = request.headers.get("user-agent");
    const hit = classify(ua, request.headers.get("referer"), request.url, request.method);
    if (hit && !(hit.kind === "referral" && optedOut(request.headers))) {
      if (context.waitUntil) context.waitUntil(send(hit, context.ip));
      else await send(hit, context.ip);
    }
    const v = viewOf(request.headers, request.url, request.method);
    if (v) { const d = device(ua), job = later(context, Promise.all([count(v.slug, v.what, d), v.engine && count(v.slug, v.engine, d)])); if (job) await job; }
  } catch {}
};

export const config = {
  path: "/*",
  onError: "bypass", // fail open: an error here must never replace the page with Netlify's error page
  excludedPath: ["/static/*", "/*.css", "/*.js", "/*.png", "/*.jpg", "/*.jpeg", "/*.webp", "/*.svg", "/*.ico", "/*.webmanifest", "/sitemap*.xml"],
};
