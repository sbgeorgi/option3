// POST /api/handoff {email, src, city}: sends ONE email to the typed address with the device-routed app link. No list, no reminder:
// the address goes only into the Resend call, never into a URL, a log, a store or a count (the count is per src only, via ns_count).
import { count, later, optedOut, device } from "../lib/ns-count.js";

const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}$/;
const SRCS = ["home", "get", "guide"];
const esc = (s) => s.replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

// Pure: returns {email, src, city} or null. src outside the allow-list becomes "other"; city is trimmed plain text, <= 80 chars, no control chars.
export function validate(b) {
  if (!b || typeof b !== "object") return null;
  const email = typeof b.email === "string" ? b.email.trim() : "";
  if (email.length > 254 || !EMAIL.test(email)) return null;
  const src = SRCS.includes(b.src) ? b.src : "other";
  const city = (typeof b.city === "string" ? b.city : "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 80);
  return { email, src, city };
}

export const link = (city) => "https://nomadswipe.com/go/app?src=email_form" + (city ? "&city=" + encodeURIComponent(city) : "");

// shortcut: per-isolate in-memory limit (each edge instance counts alone, resets on cold start); move to Netlify Blobs if abused.
const hits = new Map(), LIMIT = 5, WINDOW = 3600e3;
function limited(ip, now = Date.now()) {
  if (hits.size > 5000) hits.clear();
  const h = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  h.push(now); hits.set(ip, h);
  return h.length > LIMIT;
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export default async (request, context) => {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
  try {
    const h = request.headers, origin = h.get("origin");
    if (origin ? origin !== new URL(request.url).origin : h.get("sec-fetch-site") !== "same-origin") return json(403, { ok: false, error: "forbidden" });
    let body = null;
    try { body = JSON.parse((await request.text()).slice(0, 4096)); } catch {}
    if (body && typeof body.ns_hp === "string" && body.ns_hp.trim()) return json(200, { ok: true }); // bot filled the hidden field: look like success, send nothing
    const v = validate(body);
    if (!v) return json(400, { ok: false, error: "invalid" });
    const key = globalThis.Deno?.env.get("RESEND_API_KEY");
    if (!key) return json(503, { ok: false, error: "unavailable" });
    if (limited((context && context.ip) || h.get("x-nf-client-connection-ip") || "unknown")) return json(429, { ok: false, error: "rate" });
    const url = link(v.city), place = v.city ? " for " + v.city : "";
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "NomadSwipe <contact@nomadswipe.com>", to: [v.email], subject: "Your NomadSwipe link",
        text: `Open this on your phone to get NomadSwipe${place}:\n${url}\n\nYou asked for this on nomadswipe.com. This is the only email you will get.`,
        html: `<p>Open this on your phone to get NomadSwipe${esc(place)}:</p><p><a href="${esc(url)}">${esc(url)}</a></p><p style="color:#625E56">You asked for this on nomadswipe.com. This is the only email you will get.</p>`,
      }),
    });
    if (!r.ok) return json(502, { ok: false, error: "send" });
    if (!optedOut(h)) { const job = later(context, count(v.src, "handoff-email", device(h.get("user-agent")))); if (job) await job; }
    return json(200, { ok: true });
  } catch { return json(502, { ok: false, error: "send" }); }
};

export const config = { path: "/api/handoff", onError: "bypass" };
