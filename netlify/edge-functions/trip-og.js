// /t/<token>: gives each shared trip its own og:title / og:description / twitter:title so WhatsApp and iMessage previews differ.
// Same public read the page itself makes (get_trip_share_preview, anon key). Any error, timeout or unknown token returns the static page untouched.
// /m/<code>: the same for a swipe match invite (get_match_preview): the city, or that the invite ended.
const API = "https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/";
const KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU"; // public anon key, same constant as t/index.html
const TOKEN = /^\/t\/([A-Za-z0-9_-]{8,32})\/?$/;
const CODE = /^\/m\/([0-9a-fA-F]{10})\/?$/;
// [a friend, "invited you to swipe", live description, ended title, ended description, full title, full description]
const MATCH = {
  en: ["A friend", "invited you to swipe", "Swipe the same city deck and see the places you both liked.", "This invite has ended", "Ask your friend for a new one, or start swiping a city on your own.", "This invite is full", "12 people are already in this match. Start swiping a city on your own and invite your friends."],
  es: ["Un amigo", "te invitó a deslizar en", "Deslicen la misma ciudad y vean los lugares que les gustaron a los dos.", "Esta invitación terminó", "Pide a tu amigo una nueva o empieza a deslizar una ciudad por tu cuenta.", "Esta invitación está completa", "Ya hay 12 personas en este match. Empieza a deslizar una ciudad por tu cuenta e invita a tus amigos."],
  pt: ["Um amigo", "te convidou para deslizar em", "Deslizem a mesma cidade e vejam os lugares que os dois curtiram.", "Este convite terminou", "Peça um novo a quem te enviou ou comece a deslizar uma cidade por conta própria.", "Este convite está lotado", "Já há 12 pessoas neste match. Comece a deslizar uma cidade por conta própria e convide seus amigos."],
};
const WORDS = { en: ["place", "places", "From"], es: ["lugar", "lugares", "De"], pt: ["lugar", "lugares", "De"] };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

// null on any non-200 (including a function that does not exist yet).
async function rpc(name, args) {
  const r = await fetch(API + name, {
    method: "POST", signal: AbortSignal.timeout(1000),
    headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  return r.ok ? r.json() : null;
}

const lang = (html) => (html.match(/<html lang="(\w\w)/) || [])[1];
const withTitle = (html, title) => html
  .replace(/(<meta property="og:title" content=")[^"]*(">)/, (_, a, b) => `${a}${title}${b}\n<meta name="twitter:title" content="${title}">`)
  .replace(/<title>[^<]*<\/title>/, () => `<title>${title} · NomadSwipe</title>`); // chat apps that skip og read <title>

function send(res, out) {
  const headers = new Headers(res.headers);
  headers.delete("content-length");
  headers.delete("etag");  // it names the static page, not this rewritten one
  return new Response(out, { status: 200, headers });
}

async function match(res, code) {
  const p = await rpc("get_match_preview", { p_code: code.toLowerCase() });
  const ended = p?.expired === true;
  if (!ended && !(p?.expired === false && typeof p.city === "string" && p.city.trim())) return res;
  const html = await res.clone().text();
  const full = p.full === true;
  const [friend, invited, desc, over, again, packed, how] = MATCH[lang(html)] || MATCH.en;
  const title = esc(ended ? over : full ? packed : clip(`${p.sender_name || friend} ${invited} ${p.city.trim()}`, 90));
  const out = withTitle(html, title)
    .replace(/(<meta property="og:description" content=")[^"]*(">)/, (_, a, b) => `${a}${esc(ended ? again : full ? how : desc)}${b}`);
  return out === html ? res : send(res, out);
}

// First of 5 place photos that a chat preview can show: alive, jpeg/png/webp, at most 600000 bytes (Meta skips larger og:images).
// Probed together, read in order, so a good first photo never waits for the others.
async function cardPhoto(places) {
  const checks = (Array.isArray(places) ? places : []).map((x) => x?.photo)
    .filter((u) => typeof u === "string" && /^https:\/\//i.test(u)).slice(0, 5)
    .map(async (u) => {
      try {
        const url = new URL(u).href; // percent-encodes spaces and non-ASCII for crawlers
        const r = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(800) });
        const size = Number(r.headers.get("content-length")); // missing = 0 = unknown, skipped
        return r.status === 200 && /^image\/(jpeg|png|webp)\b/i.test(r.headers.get("content-type") || "") && size > 0 && size <= 600000 ? url : null;
      } catch {
        return null;
      }
    });
  for (const check of checks) {
    const url = await check;
    if (url) return url;
  }
  return null;
}

export default async (request, context) => {
  const res = await context.next();
  try {
    const { pathname } = new URL(request.url);
    const token = (pathname.match(TOKEN) || [])[1];
    const code = (pathname.match(CODE) || [])[1];
    if ((!token && !code) || res.status !== 200 || !(res.headers.get("content-type") || "").includes("text/html")) return res;
    if (code) return await match(res, code);
    const p = await rpc("get_trip_share_preview", { p_token: token });
    if (!p || typeof p.trip_name !== "string" || !p.trip_name.trim()) return res;
    let html = await res.clone().text();
    const [one, many, from] = WORDS[lang(html)] || WORDS.en;
    const n = Number(p.place_count) || 0;
    const title = esc(clip(p.trip_name.trim(), 80) + (n ? " · " + n + " " + (n === 1 ? one : many) : ""));
    const dests = (Array.isArray(p.destination_names) ? p.destination_names : []).filter((d) => typeof d === "string").slice(0, 4).join(", ");
    const who = typeof p.sender_username === "string" && p.sender_username && !/^user_[0-9a-f]{6,}$/i.test(p.sender_username) ? from + " " + p.sender_username : "";
    const lead = esc(clip([who, dests].filter(Boolean).join(" · "), 120));
    let out = withTitle(html, title)
      .replace(/(<meta property="og:description" content=")([^"]*)(">)/, (_, a, d, b) => `${a}${lead ? lead + ". " : ""}${d}${b}`);
    const photo = out !== html && (await cardPhoto(p.places));
    if (photo) {
      const url = esc(photo);
      out = out
        .replace(/<meta (?:property="og:image:(?:width|height)"|name="twitter:(?:card|image)") content="[^"]*">\n?/g, "") // the card's size does not describe the photo
        .replace(/<meta property="og:image" content="[^"]*">/, () => `<meta property="og:image" content="${url}">\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:image" content="${url}">`);
    }
    return out === html ? res : send(res, out);
  } catch {
    return res;
  }
};

export const config = { path: ["/t/*", "/m/*"], onError: "bypass" };
