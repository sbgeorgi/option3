// Counted store links: /go/play|app|ios/<placement>/<slug>. Always answers a 302, even on bad input or an internal error.
import { device, isHuman, optedOut, prefetched, count, later } from "../lib/ns-count.js";

// City pages (<city>-2-day-itinerary, best-travel-app-for-<city>, how-to-plan-a-trip-to-<city>) add utm_content=city-<city>: the exact shape
// the app's parseInstallDest reads (lib/tripShareLinks.ts) to open that city's deck on first launch. shortcut: slug patterns, not a page list; add a pattern per new city page family.
const CITY = /^(?:([a-z0-9]+(?:-[a-z0-9]+)*)-(?:\d+|two|three)-day-itinerary|best-travel-app-for-([a-z0-9-]+)|how-to-plan-a-trip-to-([a-z0-9-]+))$/;
const cityOf = (slug) => { const m = CITY.exec(slug || ""); return m && (m[1] || m[2] || m[3]); };
const PLAY = (medium, campaign) => {
  const city = cityOf(campaign);
  const q = `utm_source=nomadswipe.com&utm_medium=${medium}&utm_campaign=${campaign}${city ? `&utm_content=city-${city}` : ""}`;
  return `https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&${q}&referrer=${encodeURIComponent(q)}`;
};
const APPSTORE = "https://apps.apple.com/app/id6825559595";
const PLACE = /^[a-z0-9]{2,12}$/, SLUG = /^[a-z0-9-]{1,80}$/;

export default async (request, context) => {
  let loc = PLAY("go", "fallback"), job;
  try {
    const h = request.headers, ua = h.get("user-agent") || "";
    const [kind, place, slug, ...extra] = new URL(request.url).pathname.replace(/^\/go\/?/, "").split("/");
    const ok = PLACE.test(place || "") && SLUG.test(slug || "") && !extra.length;
    let what = null;
    if (kind === "play") { loc = ok ? PLAY(place, slug) : PLAY("go", "unknown"); what = place; }
    else if (kind === "app") {
      const dev = device(ua);
      if (dev === "ios") { loc = APPSTORE; what = "as-" + place; }  // iPhone readers never get a Play link, even on a bad path
      else if (!ok) loc = PLAY("go", "unknown");
      else if (dev === "android") { loc = PLAY(place, slug); what = place; }
      else { loc = `/get?s=${slug}`; what = "get-" + place; }
    } else if (kind === "ios") { loc = APPSTORE; what = "as-" + place; }
    else loc = "/";
    const real = request.method === "GET" && h.get("sec-fetch-user") === "?1" && h.get("sec-fetch-mode") === "navigate"
      && !prefetched(h) && isHuman(ua) && !optedOut(h);
    if (ok && what && real) job = later(context, count(slug, what, device(ua)));
  } catch {}
  try { if (job) await job; } catch {}
  return new Response(null, { status: 302, headers: { Location: loc, "Cache-Control": "no-store" } });
};

export const config = { path: "/go/*", onError: "bypass" };
