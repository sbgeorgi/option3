// POST /api/ios-waitlist: join or leave the iPhone launch list. The address goes only into the RPC body, never into a URL, a log or a count.
import { device, optedOut, count, later } from "../lib/ns-count.js";

// The waitlist rows stayed in their first project; only the counts moved (B36e8b1).
const RPC = "https://ysmejdqyteqmjbtljwnh.supabase.co/rest/v1/rpc/";
const KEY = "sb_publishable_UyBnWalImBRPccaDZ0i__A_V9RBSA-P"; // public by design
const HEADERS = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };

const HTTP = { ok: 200, left: 200, live: 200, invalid: 422, full: 429, error: 503 };
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}$/;

const rpc = (fn, body) => fetch(RPC + fn, { method: "POST", signal: AbortSignal.timeout(5000), headers: HEADERS, body: JSON.stringify(body) });

export default async (request, context) => {
  const json = (request.headers.get("accept") || "").includes("application/json");
  const reply = (status) => json
    ? new Response(JSON.stringify({ status }), { status: HTTP[status], headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } })
    : new Response(null, { status: 303, headers: { Location: "/iphone.html" + (status === "live" ? "" : "#w-" + status), "Cache-Control": "no-store" } });
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
  try {
    const h = request.headers, origin = h.get("origin");
    if (origin ? origin !== new URL(request.url).origin : h.get("sec-fetch-site") !== "same-origin")
      return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
    const text = (await request.text()).slice(0, 4096);
    let f = {};
    try { f = (h.get("content-type") || "").includes("json") ? JSON.parse(text) : Object.fromEntries(new URLSearchParams(text)); } catch {}
    const str = (v) => (typeof v === "string" ? v.trim() : "");
    if (str(f.ns_hp)) return reply("ok"); // bot filled the hidden field: look like success, call nothing
    const email = str(f.email), src = /^[a-z0-9-]{1,80}$/.test(str(f.src)) ? str(f.src) : "direct";
    if (!EMAIL.test(email)) return reply("invalid");
    if (str(f.action) === "leave") {
      const r = await rpc("ns_ios_waitlist_leave", { p_email: email });
      return reply(r.ok ? "left" : "error");
    }
    const r = await rpc("ns_ios_waitlist_join", { p_email: email, p_src: src });
    if (!r.ok) return reply("error");
    const status = await r.json();
    if (!["ok", "invalid", "full", "live"].includes(status)) return reply("error");
    if (status === "ok" && !optedOut(h)) {
      const job = later(context, count(src, "ios-join", device(h.get("user-agent"))));
      if (job) await job;
    }
    return reply(status);
  } catch { return reply("error"); }
};

export const config = { path: "/api/ios-waitlist", onError: "bypass" };
