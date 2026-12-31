// Partner forms (add a place, claim a place, venue codes, creator codes) post to their thank-you page. Netlify's form
// detection is off, so such a POST answered 404 and the request was lost (Bb30670). This saves it with the same RPC and field
// map as functions/submission-created.js (tests/form-save.test.js holds the two together), then shows the thank-you page.
// The forms ask for no photo; a cached page may still send one, it is not kept (#no-photo jumps to the line that says where to email it). #not-saved says a request did not reach us, #not-new that it was a duplicate or over the limit.
const RPC = "https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/submit_venue_request";
const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU"; // public by design, same key as mcp.js
const FORMS = { "add-place": "add-place", "add-place-photo": "add-place", "add-place-list": "add-place", "claim-place": "claim-place", "venue-codes": "venue-codes", "creator-codes": "creator-codes" };
const EDGE = 65536;
const str = (v, n = 120) => (typeof v === "string" ? v.replace(/[\r\n\t]+/g, " ").trim().slice(0, n) : "");

// A photo can be 7 MB and parsing it could pass the CPU limit. Only the text fields before and after it are needed, so the
// middle of a large body is dropped; the cut falls inside the photo.
async function fields(request) {
  const body = new Uint8Array(await request.arrayBuffer());
  const parts = body.length > 2 * EDGE ? [body.subarray(0, EDGE), body.subarray(-EDGE)] : [body];
  const form = await new Response(new Blob(parts), { headers: { "Content-Type": request.headers.get("content-type") || "" } }).formData();
  return Object.fromEntries(form);
}

function fromPage(request, src) {
  try {
    const u = new URL(request.headers.get("referer"));
    return u.origin === new URL(request.url).origin ? u.pathname + (/^[a-z0-9-]{1,40}$/.test(src) ? "?src=" + src : "") : "";
  } catch { return ""; }
}

async function save(form, d, page) {
  const data = {
    email: str(form === "claim-place" ? d.business_email : d.email, 254),
    person_name: str(d.name),
    place_name: str(d.place_name || d.venue_name),
    city: str(d.city, 80),
    venue_type: str(d.venue_type, 60),
    link: str(d.maps_url || d.card_link || d.channel_url, 500),
    message: str(d.message, 2000),
    role: str(d.role, 40),
    hours: str(d.hours, 160),
    permanently_closed: str(d.permanently_closed, 3),
    owner_confirms: str(d.owner_confirms, 3),
    card_on_table: str(d.card_on_table, 60),
    audience_band: str(d.audience_band, 60),
    locale: str(d.locale, 10),
    page: str(page, 200),
  };
  const r = await fetch(RPC, {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_form_name: form, p_data: data }),
  });
  if (!r.ok) throw new Error("save answered " + r.status);
  return (await r.json()) === true; // false: a duplicate, or over the hourly or daily limit
}

export default async (request, context) => {
  if (request.method !== "POST") {
    const res = await context.next();
    const out = new Response(res.body, res);
    out.headers.set("x-ns-form", "save");
    return out;
  }
  const { origin, pathname, search } = new URL(request.url);
  const page = (hash = "") => new Response(null, { status: 303, headers: { Location: pathname + search + hash, "Cache-Control": "no-store", "x-ns-form": "save" } });
  const from = request.headers.get("origin");
  if (from ? from !== origin : request.headers.get("sec-fetch-site") !== "same-origin")
    return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
  try {
    const d = await fields(request);
    if (str(d["bot-field"])) return page(); // a bot: look like success, save nothing
    const name = str(d["form-name"]);
    if (!Object.hasOwn(FORMS, name)) return page("#not-saved");
    if (name === "add-place-list") d.message = String(d.message || "").trim().replace(/\|/g, "/").replace(/\s*[\r\n]+\s*/g, " | "); // str() would run the lines together
    if (name === "add-place-list" && (!d.message || d.message.length > 2000)) return page("#not-saved"); // empty, or the end would be cut without a word
    if (!(await save(FORMS[name], d, fromPage(request, str(d.src, 41))))) return page("#not-new");
    return page(d.photo?.size > 0 ? "#no-photo" : "");
  } catch (e) {
    console.log("form-save: failed", e && e.name); // never the fields
    return page("#not-saved");
  }
};

export const config = {
  path: ["/thanks-add-place.html", "/thanks-claim-place.html", "/thanks-venue-codes.html", "/thanks-creator-codes.html",
    "/es/thanks-add-place.html", "/es/thanks-claim-place.html", "/pt/thanks-add-place.html", "/pt/thanks-claim-place.html"],
  onError: "bypass",
};
