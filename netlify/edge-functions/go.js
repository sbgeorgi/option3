// Counted store links: /go/play|app|ios/<placement>/<slug>. Always answers a 302, even on bad input or an internal error.
import { device, isHuman, optedOut, prefetched, count, later } from "../lib/ns-count.js";

// City pages (<city>-2-day-itinerary, best-travel-app-for-<city>, how-to-plan-a-trip-to-<city>) add utm_content=city-<city>: the exact shape
// the app's parseInstallDest reads (lib/tripShareLinks.ts) to open that city's deck on first launch. shortcut: slug patterns, not a page list; add a pattern per new city page family.
const CITY = /^(?:([a-z0-9]+(?:-[a-z0-9]+)*)-(?:\d+|two|three)-day-itinerary|best-travel-app-for-([a-z0-9-]+)|how-to-plan-a-trip-to-([a-z0-9-]+))$/;
const cityOf = (slug) => { const m = CITY.exec(slug || ""); return m && (m[1] || m[2] || m[3]); };
// extra rides only in the install referrer: the app reads nsdates there to date the first trip (lib/tripShareLinks.ts, B6ec232).
const PLAY = (medium, campaign, dest, extra = "") => {
  const city = cityOf(campaign);
  const q = `utm_source=nomadswipe.com&utm_medium=${medium}&utm_campaign=${campaign}${city ? `&utm_content=city-${city}` : ""}`;
  // nsdest=<city slug> in the referrer: the app opens its first deck on that city (lib/tripShareLinks.ts parseInstallDest)
  return `https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&${q}&referrer=${encodeURIComponent((dest ? `${q}&nsdest=${dest}` : q) + extra)}`;
};
const DATES = /^\d{4}-\d{2}-\d{2}(?:\.\.\d{4}-\d{2}-\d{2})?$/;
// Android in-app browsers (WebView "; wv)", Facebook, Instagram, Google app) often open https Play links as a web page
// instead of the Play app; an intent:// link hands off to Play, and Chrome falls back to the https link (Be843d8).
const IN_APP = /; wv\)|FBAN|FBAV|Instagram|GSA\/|Line\//;
const INTENT = (https) => `intent://details?${https.split("?")[1]}#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=${encodeURIComponent(https)};end`;
const APPSTORE = "https://apps.apple.com/app/id6825559595";
// App Store Connect campaign token (ct, <=40 chars) = placement-slug. No provider token (pt) exists in the repo or notes yet: add &pt= here when the owner supplies it.
// Approved App Store custom product pages by placement (ids: nomadswipe-growth/tools/asc_cpp.py list): Venue guests, Nomad communities.
const PPID = new Map([["venue", "96f4a65b-bb83-4544-9caa-97508dc62812"], ["coliving", "84563925-33d7-4eea-a75f-d3490704c8a3"]]);
const AS = (place, slug) => `${APPSTORE}?${PPID.has(place) ? `ppid=${PPID.get(place)}&` : ""}ct=${`${place || "go"}-${slug || "unknown"}`.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40)}`;
const PLACE = /^[a-z0-9]{2,12}$/, SLUG = /^[a-z0-9-]{1,80}$/, DEST = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export default async (request, context) => {
  let loc = PLAY("go", "fallback"), job;
  try {
    const h = request.headers, ua = h.get("user-agent") || "";
const url = new URL(request.url), d = url.searchParams.get("d") || "", dest = DEST.test(d) && d.length <= 64 ? d : "", dates = url.searchParams.get("nsdates") || "";
    const [kind, place, slug, ...extra] = url.pathname.replace(/^\/go\/?/, "").split("/");
    const ref = DATES.test(dates) ? "&nsdates=" + dates : "";
    const ok = PLACE.test(place || "") && SLUG.test(slug || "") && !extra.length;
    let what = null;
    if (kind === "play") {
      loc = ok ? PLAY(place, slug, dest, ref) : PLAY("go", "unknown"); what = place;
      if (device(ua) === "ios") { loc = AS(place, slug); what = "as-" + place; }  // iPhone readers on a Play link get the App Store (B09a022)
    }
    else if (kind === "app") {
      const dev = device(ua);
      if (dev === "ios") { loc = AS(place, slug); what = "as-" + place; }  // iPhone readers never get a Play link, even on a bad path
      else if (!ok) loc = dev === "android" ? PLAY("go", "unknown") : `/get${dest ? "?d=" + dest : ""}`;  // Macintosh covers iPadOS Safari: /get checks maxTouchPoints and shows App Store, QR or Add to Dock
      else if (dev === "android") { loc = PLAY(place, slug, dest, ref); what = place; }
      else if (/CrOS/.test(ua)) { loc = PLAY("chromeos", slug, "", ref); what = place; }  // Chromebooks run Play apps (B68c345)
      else { loc = `/get?s=${slug}${dest ? "&d=" + dest : ""}`; what = "get-" + place; }
    } else if (kind === "ios") {
      loc = AS(place, slug); what = "as-" + place;
      if (device(ua) === "android") { loc = ok ? PLAY(place, slug) : PLAY("go", "unknown"); what = ok ? place : null; }  // Android readers on an App Store link get Play (B09a022)
      else if (ok && place !== "get" && slug !== "get" && /^(windows|linux)$/.test(device(ua))) { loc = `/get?s=${slug}`; what = "get-" + place; }  // no App Store on these computers: show the QR page; its own badge (place get) still opens the store (B939ae2)
    }
    else loc = "/";
    // WebKit sends no Sec-Fetch-User (WebKit bug 247697): every iOS browser and Mac Safari use navigate + dest=document instead (B45e8a6)
    const webkit = /AppleWebKit/.test(ua) && (/iPhone|iPad|iPod/.test(ua) || !/Chrome|Chromium|CriOS|Edg|OPR|Firefox/.test(ua));
    const user = h.get("sec-fetch-user") === "?1" || (webkit && !h.has("sec-fetch-user") && h.get("sec-fetch-dest") === "document");
    const real = request.method === "GET" && user && h.get("sec-fetch-mode") === "navigate"
      && !prefetched(h) && isHuman(ua) && !optedOut(h);
    if (ok && what && real) job = later(context, count(slug, what, device(ua)));
    if (loc.startsWith("https://play.google.com/") && device(ua) === "android" && IN_APP.test(ua)) loc = INTENT(loc);
  } catch {}
  try { if (job) await job; } catch {}
  return new Response(null, { status: 302, headers: { Location: loc, "Cache-Control": "no-store" } });
};

export const config = { path: "/go/*", onError: "bypass" };
