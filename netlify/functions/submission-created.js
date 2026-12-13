// Netlify runs this on every verified (non-spam) form submission. For venue requests it sends ONE transactional
// email to the address the submitter typed: a thank-you with the city deck link and the venue's own install (QR) link.
// Needs env RESEND_API_KEY and RESEND_FROM (a sender on a domain verified in Resend; none is verified for nomadswipe.com
// as of 2026-12-11). Either missing: log and return 200 without sending. Never cc/bcc, never a list.
//
// Fields read from the Netlify payload (payload.form_name, payload.data.*):
//   form_name    "add-place" or "claim-place"; any other form is ignored
//   email        recipient on add-place
//   business_email  recipient on claim-place
//   place_name   venue name (max 120 chars)
//   city         venue city (max 60 chars)
//   referrer     page the form was sent from; Netlify records it
//   bot-field    honeypot; any value means no email
// shortcut: field names assumed until the add-place/claim-place forms land; match them then (no form markup on main
// has business_email or referrer yet).
// Slug = slugify(place + " " + city), the same value tools/venue_card.py --slug must use for the venue QR link.
const VENUE_FORMS = { "add-place": "email", "claim-place": "business_email" }; // form name -> its email field
const EMAIL = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,255}$/;
const SITE = "https://nomadswipe.com";
const str = (v, n = 120) => (typeof v === "string" ? v.replace(/[\r\n\t]+/g, " ").trim().slice(0, n) : "");
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

// The city guide page the form was sent from (Netlify records its address as data.referrer), else "".
// shortcut: any on-site page other than home and the thanks pages counts as a city guide, tighten when the guide URLs are fixed.
function guideUrl(referrer) {
  try {
    const u = new URL(referrer);
    if (u.origin === SITE && !["/", "/index.html", "/thanks-add-place.html", "/thanks-claim-place.html"].includes(u.pathname)) return SITE + u.pathname;
  } catch {}
  return "";
}

exports.handler = async (event) => {
  const ok = { statusCode: 200, body: "" };
  try {
    const p = JSON.parse(event.body || "{}").payload || {};
    if (!Object.hasOwn(VENUE_FORMS, p.form_name)) return ok;
    const field = VENUE_FORMS[p.form_name];
    const d = p.data || {};
    if (str(d["bot-field"])) return ok;
    const to = str(d[field], 254);
    if (!EMAIL.test(to)) return ok;
    const key = process.env.RESEND_API_KEY, from = process.env.RESEND_FROM;
    if (!key || !from) { console.log("submission-created: RESEND_API_KEY or RESEND_FROM not set, no email sent"); return ok; }

    const place = str(d.place_name), city = str(d.city, 60), named = !!(place && city);
    const guide = guideUrl(d.referrer);
    const link = guide ? `The ${city || "city"} deck: ${guide}` : `NomadSwipe: ${SITE}/`;
    const id = named ? slug(`${place} ${city}`) : "";
    const qr = id.length >= 3 ? `${SITE}/go/play/venue/${id}` : "";
    const thanks = named ? `Thanks for sending ${place} (${city}) to NomadSwipe.` : "Thanks for your request on NomadSwipe.";
    const qrText = "Your own install link, for a QR code on a table card or a menu: ";
    const qrNote = "The link opens NomadSwipe on Google Play. The printable A6 card with this QR is made on request: reply to this email.";
    const foot = "This is a one-time reply to your request.";
    // Paste-ready text, only with a QR link: a 3-line guest welcome and a Google Business Profile post (<= 300 chars).
    const welcome = qr ? [`Welcome to ${place}!`, `Planning what to do in ${city}? NomadSwipe helps you find places to go.`, `Install it on Google Play: ${qr} (venue code: ${id})`].join("\n") : "";
    const gbpCore = `Plan your stay in ${city} with NomadSwipe on Google Play: ${qr} (code ${id})`;
    const gbp = qr ? (`${place}: ${gbpCore}`.length <= 300 ? `${place}: ${gbpCore}` : gbpCore) : "";
    const wHead = "Paste this at your check-in desk or in your house manual:", gHead = "Paste this into a Google Business Profile post:";
    const lines = [`Hi,`, thanks, link];
    if (qr) lines.push(`${qrText}${qr}\n${qrNote}`, `${wHead}\n${welcome}`, `${gHead}\n${gbp}`);
    lines.push(foot, `NomadSwipe`);
    const linkHtml = guide ? `The ${esc(city || "city")} deck: <a href="${esc(guide)}">${esc(guide)}</a>` : `NomadSwipe: <a href="${SITE}/">${SITE}/</a>`;
    const html = `<p>Hi,</p><p>${esc(thanks)}</p><p>${linkHtml}</p>`
      + (qr ? `<p>${qrText}<a href="${esc(qr)}">${esc(qr)}</a><br>${qrNote}</p>` : "")
      + (qr ? `<p>${wHead}<br>${esc(welcome).replace(/\n/g, "<br>")}</p><p>${gHead}<br>${esc(gbp)}</p>` : "")
      + `<p>${foot}</p><p>NomadSwipe</p>`;

    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: named ? `Your ${city} request for ${place} on NomadSwipe` : "Thanks for your request on NomadSwipe", text: lines.join("\n\n"), html }),
    });
    if (!r.ok) console.log("submission-created: Resend answered", r.status);
  } catch (e) { console.log("submission-created: failed", e && e.message); }
  return ok;
};
