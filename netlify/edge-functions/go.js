// Counted store links: /go/play|app|ios/<placement>/<slug>. Always answers a 302, even on bad input or an internal error.
import { device, isHuman, optedOut, prefetched, count, later } from "../lib/ns-count.js";

// extra rides only in the install referrer: the app reads nsdates there to date the first trip (lib/tripShareLinks.ts, B6ec232).
const PLAY = (medium, campaign, extra = "") => {
  const q = `utm_source=nomadswipe.com&utm_medium=${medium}&utm_campaign=${campaign}`;
  return `https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&${q}&referrer=${encodeURIComponent(q + extra)}`;
};
const DATES = /^\d{4}-\d{2}-\d{2}(?:\.\.\d{4}-\d{2}-\d{2})?$/;
// Android in-app browsers (WebView "; wv)", Facebook, Instagram, Google app) often open https Play links as a web page
// instead of the Play app; an intent:// link hands off to Play, and Chrome falls back to the https link (Be843d8).
const IN_APP = /; wv\)|FBAN|FBAV|Instagram|GSA\/|Line\//;
const INTENT = (https) => `intent://details?${https.split("?")[1]}#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=${encodeURIComponent(https)};end`;
const APPSTORE = "https://apps.apple.com/app/id6825559595";
const PLACE = /^[a-z0-9]{2,12}$/, SLUG = /^[a-z0-9-]{1,80}$/;

export default async (request, context) => {
  let loc = PLAY("go", "fallback"), job;
  try {
    const h = request.headers, ua = h.get("user-agent") || "";
    const url = new URL(request.url), dates = url.searchParams.get("nsdates") || "";
    const [kind, place, slug, ...extra] = url.pathname.replace(/^\/go\/?/, "").split("/");
    const ref = DATES.test(dates) ? "&nsdates=" + dates : "";
    const ok = PLACE.test(place || "") && SLUG.test(slug || "") && !extra.length;
    let what = null;
    if (kind === "play") { loc = ok ? PLAY(place, slug, ref) : PLAY("go", "unknown"); what = place; }
    else if (kind === "app") {
      const dev = device(ua);
      if (dev === "ios") { loc = APPSTORE; what = "as-" + place; }  // iPhone readers never get a Play link, even on a bad path
      else if (!ok) loc = PLAY("go", "unknown");
      else if (dev === "android") { loc = PLAY(place, slug, ref); what = place; }
      else if (/CrOS/.test(ua)) { loc = PLAY("chromeos", slug, ref); what = place; }  // Chromebooks run Play apps (B68c345)
      else { loc = `/get?s=${slug}`; what = "get-" + place; }
    } else if (kind === "ios") { loc = APPSTORE; what = "as-" + place; }
    else loc = "/";
    const real = request.method === "GET" && h.get("sec-fetch-user") === "?1" && h.get("sec-fetch-mode") === "navigate"
      && !prefetched(h) && isHuman(ua) && !optedOut(h);
    if (ok && what && real) job = later(context, count(slug, what, device(ua)));
    if (loc.startsWith("https://play.google.com/") && device(ua) === "android" && IN_APP.test(ua)) loc = INTENT(loc);
  } catch {}
  try { if (job) await job; } catch {}
  return new Response(null, { status: 302, headers: { Location: loc, "Cache-Control": "no-store" } });
};

export const config = { path: "/go/*", onError: "bypass" };
