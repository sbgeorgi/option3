// /get?s=<partner link>&d=<city> (go.js sends link preview fetchers here): the chat preview names the city, not "Get NomadSwipe".
// Only preview fetchers are touched. For everyone else this returns nothing, so the request goes on exactly as without it.
// Unknown city, error or timeout: the page as it was.

// Fetcher user agents only: apps' in-app browsers (FBAN, LinkedInApp, TwitterAndroid) are people and do not match.
const PREVIEW = /^WhatsApp\/|facebookexternalhit|Facebot|Twitterbot|Slackbot|TelegramBot|Discordbot|LinkedInBot|SkypeUriPreview/i;
const ORIGIN = "https://nomadswipe.com";

// [title, description]; {c} is the city
const TEXT = {
  en: ["{c}: places to swipe for your stay", "NomadSwipe plans by swiping. Swipe places in {c} and see the ones you keep on a map."],
  es: ["{c}: lugares para deslizar durante tu estancia", "NomadSwipe planifica deslizando. Desliza lugares de {c} y mira en el mapa los que guardas."],
  pt: ["{c}: lugares para deslizar na sua estadia", "O NomadSwipe planeja deslizando. Deslize lugares de {c} e veja no mapa os que você guardar."],
  de: ["{c}: Orte zum Swipen für deinen Aufenthalt", "NomadSwipe plant per Wischen. Wisch dich durch Orte in {c} und sieh die gemerkten auf der Karte."],
  it: ["{c}: luoghi da scorrere per il tuo soggiorno", "NomadSwipe pianifica con uno swipe. Scorri i luoghi di {c} e guarda sulla mappa quelli che tieni."],
  fr: ["{c} : des lieux à swiper pour votre séjour", "NomadSwipe planifie en swipant. Parcourez des lieux à {c} et voyez sur la carte ceux que vous gardez."],
};
// slug -> the name as written, only where capitalising the slug's words gets it wrong
const SPELL = { "sao-paulo": "São Paulo", medellin: "Medellín", bogota: "Bogotá", cancun: "Cancún", florianopolis: "Florianópolis" };
const cityName = (slug) => SPELL[slug] || slug.split("-").map((w) => (w === "de" ? w : w[0].toUpperCase() + w.slice(1))).join(" ");

// The known cities are the ones the site's store links use (static/ns/dest.js). That file is a browser script which publishes on window.
let loading;
const knownCities = () => (loading ||= (async () => {
  const had = "window" in globalThis;
  if (!had) globalThis.window = {};
  try {
    const m = await import("../../static/ns/dest.js");
    return m.default || globalThis.window.NSDest;
  } finally { if (!had) delete globalThis.window; }
})());

// The city's hero photo where the site has one, else null (the page keeps its own card image).
async function photo(request, slug) {
  const path = `/static/ns/hero/${slug}-1600.jpg`;
  try {
    const r = await fetch(new URL(path, request.url), { method: "HEAD", signal: AbortSignal.timeout(800) });
    return r.status === 200 && /^image\/jpeg\b/i.test(r.headers.get("content-type") || "") ? ORIGIN + path : null;
  } catch {
    return null;
  }
}

export default async (request, context) => {
  let res;
  try {
    if (request.method !== "GET" || !PREVIEW.test(request.headers.get("user-agent") || "")) return;
    const q = new URL(request.url).searchParams, d = q.get("d") || "";
    if (!/^[a-z0-9-]{1,80}$/.test(q.get("s") || "") || !/^[a-z0-9-]{1,64}$/.test(d)) return;
    const slug = (await knownCities()).slug(d);  // only a name from that list reaches the HTML, never the address
    if (!slug) return;
    res = await context.next();
    if (res.status !== 200 || !(res.headers.get("content-type") || "").includes("text/html")) return res;
    const html = await res.clone().text();
    const city = cityName(slug), words = TEXT[(html.match(/<html lang="(\w\w)/) || [])[1]] || TEXT.en;
    const [title, desc] = words.map((t) => t.replace("{c}", city));
    const image = await photo(request, slug);
    const drop = image ? /<meta (?:property="og:(?:title|description|image(?::\w+)?)"|name="twitter:(?:card|title|description|image)") content="[^"]*">\n?/g
      : /<meta (?:property="og:(?:title|description)"|name="twitter:(?:title|description)") content="[^"]*">\n?/g;
    const tags = [`<meta property="og:title" content="${title}">`, `<meta property="og:description" content="${desc}">`,
      ...(image ? [`<meta property="og:image" content="${image}">`, `<meta name="twitter:card" content="summary_large_image">`] : [])].join("\n");
    const out = html.replace(drop, "").replace(/<title>[^<]*<\/title>/, () => `<title>${title} · NomadSwipe</title>\n${tags}`);
    if (!out.includes(tags)) return res;
    const headers = new Headers(res.headers);
    headers.delete("content-length");
    headers.delete("etag");  // it names the static page, not this rewritten one
    return new Response(out, { status: 200, headers });
  } catch {
    return res;
  }
};

export const config = { path: "/get", onError: "bypass" };
