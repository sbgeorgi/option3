// Shared by go.js, ios-waitlist.js and agent-log.js: first-party aggregate counts (no IP, no cookie, no identifier).
// Kept outside netlify/edge-functions/ so Netlify does not deploy it as a function.
export const RPC = "https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/";
export const KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU"; // public by design, same constant as agent-log.js
export const HEADERS = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };

export function device(ua) {
  ua = ua || "";
  if (/Android/i.test(ua)) return "android"; // before Linux: Android UAs say Linux too
  if (/iPhone|iPad|iPod/.test(ua)) return "ios";
  if (/Macintosh/.test(ua)) return "mac";
  if (/Windows/.test(ua)) return "windows";
  if (/Linux|CrOS/.test(ua)) return "linux";
  return "other";
}

// Link previews: "WhatsApp/2..." and TelegramBot (caught by bot). In-app browsers add the name at the end ("... Telegram-Android/11.3.3"): those are people.
const BOT = /bot|crawl|spider|slurp|fetch|preview|headless|lighthouse|pingdom|monitor|curl|wget|python|http-?client|scrapy|facebookexternalhit|^whatsapp\/|slack|discord|embed/i;
export const isHuman = (ua) => !!ua && ua.length >= 20 && !BOT.test(ua);

export const optedOut = (h) => h.get("sec-gpc") === "1" || h.get("dnt") === "1";

export const prefetched = (h) => /prefetch|prerender/i.test((h.get("purpose") || "") + " " + (h.get("sec-purpose") || ""));

export async function count(slug, what, dev) {
  try {
    await fetch(RPC + "ns_count", { method: "POST", signal: AbortSignal.timeout(3000), headers: HEADERS, body: JSON.stringify({ p_slug: slug, p_what: what, p_device: dev }) });
  } catch {}
}

// Runs a count without making the response wait for it; waitUntil when the platform has it, else at most 1 s.
export function later(context, p) {
  if (context && context.waitUntil) context.waitUntil(p);
  else return Promise.race([p, new Promise((r) => setTimeout(r, 1000))]);
}
