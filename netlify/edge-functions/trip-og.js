// /t/<token>: gives each shared trip its own og:title / og:description / twitter:title so WhatsApp and iMessage previews differ.
// Same public read the page itself makes (get_trip_share_preview, anon key). Any error, timeout or unknown token returns the static page untouched.
const RPC = "https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/get_trip_share_preview";
const KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU"; // public anon key, same constant as t/index.html
const TOKEN = /^\/t\/([A-Za-z0-9_-]{8,32})\/?$/;
const WORDS = { en: ["place", "places", "From"], es: ["lugar", "lugares", "De"], pt: ["lugar", "lugares", "De"] };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export default async (request, context) => {
  const res = await context.next();
  try {
    const token = (new URL(request.url).pathname.match(TOKEN) || [])[1];
    if (!token || res.status !== 200 || !(res.headers.get("content-type") || "").includes("text/html")) return res;
    const r = await fetch(RPC, {
      method: "POST", signal: AbortSignal.timeout(1000),
      headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_token: token }),
    });
    const p = r.ok ? await r.json() : null;
    if (!p || typeof p.trip_name !== "string" || !p.trip_name.trim()) return res;
    let html = await res.clone().text();
    const [one, many, from] = WORDS[(html.match(/<html lang="(\w\w)/) || [])[1]] || WORDS.en;
    const n = Number(p.place_count) || 0;
    const title = esc(clip(p.trip_name.trim(), 80) + (n ? " · " + n + " " + (n === 1 ? one : many) : ""));
    const dests = (Array.isArray(p.destination_names) ? p.destination_names : []).filter((d) => typeof d === "string").slice(0, 4).join(", ");
    const who = typeof p.sender_username === "string" && p.sender_username && !/^user_[0-9a-f]{6,}$/i.test(p.sender_username) ? from + " " + p.sender_username : "";
    const lead = esc(clip([who, dests].filter(Boolean).join(" · "), 120));
    const photo = (Array.isArray(p.places) ? p.places : []).map((x) => x?.photo).find((u) => typeof u === "string" && /^https:\/\//i.test(u));
    let out = html
      .replace(/(<meta property="og:title" content=")[^"]*(">)/, (_, a, b) => `${a}${title}${b}\n<meta name="twitter:title" content="${title}">`)
      .replace(/(<meta property="og:description" content=")([^"]*)(">)/, (_, a, d, b) => `${a}${lead ? lead + ". " : ""}${d}${b}`)
      .replace(/<title>[^<]*<\/title>/, `<title>${title} · NomadSwipe</title>`); // chat apps that skip og read <title>
    if (photo && out !== html) {
      const url = esc(photo);
      out = out
        .replace(/<meta (?:property="og:image:(?:width|height)"|name="twitter:(?:card|image)") content="[^"]*">\n?/g, "") // the card's size does not describe the photo
        .replace(/<meta property="og:image" content="[^"]*">/, () => `<meta property="og:image" content="${url}">\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:image" content="${url}">`);
    }
    if (out === html) return res;
    const headers = new Headers(res.headers);
    headers.delete("content-length");
    return new Response(out, { status: 200, headers });
  } catch {
    return res;
  }
};

export const config = { path: "/t/*", onError: "bypass" };
