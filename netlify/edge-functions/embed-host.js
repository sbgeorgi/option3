// B532556: which external sites frame our embeds. Counts the Referer host only (no path, no IP, no cookie) per load of /embed/* and /trip-card/*.
// Never alters or delays the response. site_counts slugs allow [a-z0-9-] only, so dots become "--" (example.com -> example--com).
import { device, isHuman, optedOut, prefetched, count, later } from "../lib/ns-count.js";

export function embedHost(referer) {
  let h = "";
  try { h = new URL(referer).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; }
  if (!h || /(^|\.)nomadswipe\.com$/.test(h) || /^(localhost|[\d.]+)$/.test(h)) return "";
  const slug = h.replace(/\./g, "--").replace(/[^a-z0-9-]/g, "");
  return slug.length <= 80 ? slug : "";
}

export default async (request, context) => {
  try {
    const h = request.headers, ua = h.get("user-agent") || "", host = embedHost(h.get("referer") || "");
    if (host && request.method === "GET" && isHuman(ua) && !optedOut(h) && !prefetched(h)) later(context, count(host, "embed-load", device(ua)));
  } catch {}
  return context.next();
};

export const config = { path: ["/embed/*", "/trip-card/*"], onError: "bypass" };
