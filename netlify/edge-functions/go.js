// Counted store links: /go/play|app|ios/<placement>/<slug>. Always answers a 302, even on bad input or an internal error.
import { device, isHuman, optedOut, prefetched, count, later } from "../lib/ns-count.js";

// City pages (<city>-2-day-itinerary, 5-days-in-<city>-itinerary, best-travel-app-for-, how-to-plan-a-trip-to-, best-time-, how-much-is-a-week-in-, what-is-closed-on-monday-in-<city>) add utm_content=city-<city>: the exact shape
// the app's parseInstallDest reads (lib/tripShareLinks.ts) to open that city's deck on first launch. shortcut: slug patterns, not a page list; add a pattern per new city page family.
const CITY = /^(?:([a-z0-9]+(?:-[a-z0-9]+)*)-(?:\d+|two|three)-day-itinerary|\d+-days-in-([a-z0-9-]+)-itinerary|(?:best-travel-app-for|how-to-plan-a-trip-to|best-time|how-much-is-a-week-in|what-is-closed-on-monday-in)-([a-z0-9-]+))$/;
// The app opens the first city with exactly this name, so these need another name, or none (its default deck beats a wrong country): Bali is
// Cameroon's, Las Vegas Honduras's, Valencia Venezuela's. shortcut: hand list, checked 2026-12-26; drop las-vegas once most phones have the app fix (B217a04).
const APP_CITY = { nyc: "new-york-city", bali: "denpasar", "las-vegas": "", valencia: "" };
const appCity = (c) => (Object.hasOwn(APP_CITY, c) ? APP_CITY[c] : c);
const cityOf = (slug) => { const m = CITY.exec(slug || ""); return m ? appCity(m[1] || m[2] || m[3]) : ""; };
// extra rides only in the install referrer: the app reads nsdates there to date the first trip (lib/tripShareLinks.ts, B6ec232).
// utm_* a share link arrived with (Bb23ac4) replace the defaults in the Play referrer; anything outside UTM_IN is dropped.
const UTM_IN = /^[A-Za-z0-9_.-]{1,64}$/;
const utmIn = (sp) => Object.fromEntries(["utm_source", "utm_medium", "utm_campaign", "utm_content"].filter((k) => UTM_IN.test(sp.get(k) || "")).map((k) => [k, sp.get(k)]));
const PLAY = (medium, campaign, dest, extra = "", inc = {}) => {
  const city = cityOf(campaign);
  dest = appCity(dest);
  const q = Object.entries({ utm_source: "nomadswipe.com", utm_medium: medium, utm_campaign: campaign, ...(city && { utm_content: `city-${city}` }), ...inc }).map((p) => p.join("=")).join("&");
  if (!dest && inc.utm_content) dest = city;  // the link's own utm_content replaced city-<slug>: keep the city in nsdest
  // nsdest=<city slug> in the referrer: the app opens its first deck on that city (lib/tripShareLinks.ts parseInstallDest)
  return `https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&${q}&referrer=${encodeURIComponent((dest ? `${q}&nsdest=${dest}` : q) + extra)}`;
};
// ?to= on a computer's "copy", "email" or "WhatsApp" link (result-qr.js): open that result on this site, counted like the store link. Own pages only.
const TO = /^\/(?:(?:es|pt|id)\/)?[a-z0-9-]+\.html(\?[!-~]*)?$/;
// Cities with a deck at /discover?city= (DECKS in static/ns/dest.js): a computer opens a city feed's link there (Bc821c4).
const DECKS = "amsterdam athens barcelona budapest lisbon mexico-city porto rome".split(" ");
const DATES = /^\d{4}-\d{2}-\d{2}(?:\.\.\d{4}-\d{2}-\d{2})?$/;
// Android in-app browsers (WebView "; wv)", Facebook, Instagram, Google app) often open https Play links as a web page
// instead of the Play app; an intent:// link hands off to Play, and Chrome falls back to the https link (Be843d8).
const IN_APP = /; wv\)|FBAN|FBAV|Instagram|GSA\/|Line\//;
const INTENT = (https) => `intent://details?${https.split("?")[1]}#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=${encodeURIComponent(https)};end`;
// A calendar or feed link opens the installed app (Bbd8b97, the t/index.html pattern). The fallback is this same link marked nsweb=1,
// which answers the plain Play 302: with a direct Play fallback the tap dead-ends when the app is missing. Chrome only: other
// browsers and WebViews add their own token or "Version/" and keep the plain 302.
const CHROME = /Android.*Chrome\/[\d.]+( Mobile)?( Safari\/[\d.]+)?$/;
const appIntent = (ua) => CHROME.test(ua) && !/Version\/|SamsungBrowser/.test(ua) && !IN_APP.test(ua) && isHuman(ua);
const OPEN = (url) => {
  const web = new URL(url);
  web.searchParams.set("nsweb", "1");
  return `intent://home#Intent;scheme=nomadswipe;package=com.gchertkov.SwipeNomad;S.browser_fallback_url=${encodeURIComponent(web.href)};end`;
};
const APPSTORE = "https://apps.apple.com/app/id6825559595";
// App Store Connect campaign token (ct, <=40 chars) = placement-slug. No provider token (pt) exists in the repo or notes yet: add &pt= here when the owner supplies it.
// Approved App Store custom product pages by placement (ids: nomadswipe-growth/tools/asc_cpp.py list): Venue guests, Nomad communities.
const PPID = new Map([["venue", "96f4a65b-bb83-4544-9caa-97508dc62812"], ["coliving", "84563925-33d7-4eea-a75f-d3490704c8a3"]]);
// A share link's utm_source-utm_medium takes the place of placement-slug in ct.
const AS = (place, slug, inc = {}) => `${APPSTORE}?${PPID.has(place) ? `ppid=${PPID.get(place)}&` : ""}ct=${(inc.utm_source && inc.utm_medium ? `${inc.utm_source}-${inc.utm_medium}` : `${place || "go"}-${slug || "unknown"}`).toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40)}`;
const ARTICLE = /^(top|early|mid|closing|inline)$/;
const ownPage = (ref, host) => { try { return new URL(ref).host === host; } catch { return false; } };
const PLACE = /^[a-z0-9]{2,12}$/, SLUG = /^[a-z0-9-]{1,80}$/, DEST = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export default async (request, context) => {
  let loc = PLAY("go", "fallback"), job;
  try {
    const h = request.headers, ua = h.get("user-agent") || "";
const url = new URL(request.url), d = url.searchParams.get("d") || "", dest = DEST.test(d) && d.length <= 64 ? d : "", dates = url.searchParams.get("nsdates") || "";
    const [kind, place, slug, ...extra] = url.pathname.replace(/^\/go\/?/, "").split("/");
    const ref = DATES.test(dates) ? "&nsdates=" + dates : "";
    const ok = PLACE.test(place || "") && SLUG.test(slug || "") && !extra.length;
    const inc = utmIn(url.searchParams);
    // computers go to /get: what must reach the phone link rides in its query (get.html nsPhoneLink)
    const get = (...q) => { const all = [...q, ...Object.entries(inc).map((p) => p.join("="))].filter(Boolean).join("&"); return all ? "/get?" + all : "/get"; };
    let what = null;
    if (kind === "play") {
      loc = ok ? PLAY(place, slug, dest, ref, inc) : PLAY("go", "unknown", "", "", inc); what = place;
      if (device(ua) === "ios") { loc = AS(place, slug, inc); what = "as-" + place; }  // iPhone readers on a Play link get the App Store (B09a022)
    }
    else if (kind === "app") {
      const dev = device(ua);
      if (dev === "ios") { loc = AS(place, slug, inc); what = "as-" + place; }  // iPhone readers never get a Play link, even on a bad path
      else if (!ok) loc = dev === "android" ? PLAY("go", "unknown", "", "", inc) : get(dest && "d=" + dest);  // Macintosh covers iPadOS Safari: /get checks maxTouchPoints and shows App Store, QR or Add to Dock
      else if (dev === "android") { loc = PLAY(place, slug, dest, ref, inc); what = place; }
      else if (/CrOS/.test(ua)) { loc = PLAY("chromeos", slug, "", ref, inc); what = place; }  // Chromebooks run Play apps (B68c345)
      else if (place === "feed" && DECKS.includes(slug)) { loc = ["/discover?city=" + slug, ...Object.entries(inc).map((p) => p.join("="))].join("&"); what = "get-" + place; }
      else { loc = get("s=" + slug, dest && "d=" + dest); what = "get-" + place; }
    } else if (kind === "ios") {
      loc = AS(place, slug, inc); what = "as-" + place;
      if (device(ua) === "android") { loc = ok ? PLAY(place, slug, "", "", inc) : PLAY("go", "unknown", "", "", inc); what = ok ? place : null; }  // Android readers on an App Store link get Play (B09a022)
      else if (ok && place !== "get" && slug !== "get" && /^(windows|linux)$/.test(device(ua))) { loc = get("s=" + slug); what = "get-" + place; }  // no App Store on these computers: show the QR page; its own badge (place get) still opens the store (B939ae2)
    }
    else loc = "/";
    const to = url.searchParams.get("to") || "";
    if (ok && kind === "app" && (place === "qr" || place === "copy") && TO.test(to)) loc = to;
    // WebKit sends no Sec-Fetch-User (WebKit bug 247697): every iOS browser and Mac Safari use navigate + dest=document instead (B45e8a6)
    const webkit = /AppleWebKit/.test(ua) && (/iPhone|iPad|iPod/.test(ua) || !/Chrome|Chromium|CriOS|Edg|OPR|Firefox/.test(ua));
    const user = h.get("sec-fetch-user") === "?1" || (webkit && !h.has("sec-fetch-user") && h.get("sec-fetch-dest") === "document");
    const real = request.method === "GET" && user && h.get("sec-fetch-mode") === "navigate"
      && !prefetched(h) && isHuman(ua) && !optedOut(h);
    // /get opens Play by script on Android, which is no tap; the page reports it here just before it leaves (B66374e). Same counters, same opt-outs; the hyphen keeps it out of every tap count.
    if (request.method === "POST") {
      if (kind === "play" && place === "get" && slug === "auto" && !extra.length && h.get("sec-fetch-site") === "same-origin" && device(ua) === "android" && isHuman(ua) && !optedOut(h)) await later(context, count("get", "auto-get", "android"));
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }
    const opens = ok && (place === "ics" || place === "feed") && appIntent(ua);
    const fellBack = opens && url.searchParams.get("nsweb") === "1";  // the tap was counted on the first request
    // A tap on our own page carries our Referer (Referrer-Policy in netlify.toml). Computer hits on an article button without it are mostly programs
    // (2,656 computer against 75 phone taps in 28 d, B16f6f0): counted apart as "ext-...", which no tap report reads as a tap.
    if (ok && what && ARTICLE.test(place) && /^(mac|windows|linux)$/.test(device(ua)) && !ownPage(h.get("referer"), url.host)) what = "ext-" + what;
    if (ok && what && real && !fellBack) job = later(context, count(slug, what, device(ua)));
    if (loc.startsWith("https://play.google.com/") && device(ua) === "android" && IN_APP.test(ua)) loc = INTENT(loc);
    if (opens && !fellBack && loc.startsWith("https://play.google.com/")) loc = OPEN(url);
  } catch {}
  try { if (job) await job; } catch {}
  return new Response(null, { status: 302, headers: { Location: loc, "Cache-Control": "no-store" } });
};

export const config = { path: "/go/*", onError: "bypass" };
