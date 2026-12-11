// Netlify runs this on every verified (non-spam) form submission. For venue requests it sends ONE transactional
// email to the address the submitter typed: a thank-you with the city deck link and the venue's own install (QR) link.
// Needs env RESEND_API_KEY and RESEND_FROM (a sender on a domain verified in Resend; none is verified for nomadswipe.com
// as of 2026-12-11). Either missing: log and return 200 without sending. Never cc/bcc, never a list.
const VENUE_FORMS = { "add-place": "email", "claim-place": "business_email" }; // form name -> its email field
const EMAIL = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,255}$/;
const SITE = "https://nomadswipe.com";
const str = (v, n = 120) => (typeof v === "string" ? v.replace(/[\r\n\t]+/g, " ").trim().slice(0, n) : "");
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

// The deck page is the city guide the form was sent from (Netlify records its address as data.referrer); else the site home.
function deckUrl(referrer) {
  try {
    const u = new URL(referrer);
    if (u.origin === SITE && u.pathname !== "/thanks-add-place.html" && u.pathname !== "/thanks-claim-place.html") return SITE + u.pathname;
  } catch {}
  return SITE + "/";
}

exports.handler = async (event) => {
  const ok = { statusCode: 200, body: "" };
  try {
    const p = JSON.parse(event.body || "{}").payload || {};
    const field = VENUE_FORMS[p.form_name];
    if (!field) return ok;
    const d = p.data || {};
    if (str(d["bot-field"])) return ok;
    const to = str(d[field], 254);
    if (!EMAIL.test(to)) return ok;
    const key = process.env.RESEND_API_KEY, from = process.env.RESEND_FROM;
    if (!key || !from) { console.log("submission-created: RESEND_API_KEY or RESEND_FROM not set, no email sent"); return ok; }

    const place = str(d.place_name) || "your place", city = str(d.city, 60) || "your city";
    const deck = deckUrl(d.referrer);
    const id = slug(`${place} ${city}`);
    const qr = id.length >= 3 ? `${SITE}/go/play/venue/${id}` : "";
    const lines = [
      `Hi,`,
      `Thanks for sending ${place} (${city}) to NomadSwipe. We review each request by hand and will write again if we need anything.`,
      `The ${city} deck: ${deck}`,
    ];
    if (qr) lines.push(`Your own install link, for a QR code on a table card or a menu: ${qr}\nInstalls through it are counted for ${place}. The printable A6 card with this QR is made on request: reply to this email.`);
    lines.push(`If this was not you, ignore this email: nothing is published and your address is not added to any list.`, `NomadSwipe`);
    const html = `<p>Hi,</p><p>Thanks for sending ${esc(place)} (${esc(city)}) to NomadSwipe. We review each request by hand and will write again if we need anything.</p>`
      + `<p>The ${esc(city)} deck: <a href="${esc(deck)}">${esc(deck)}</a></p>`
      + (qr ? `<p>Your own install link, for a QR code on a table card or a menu: <a href="${esc(qr)}">${esc(qr)}</a><br>Installs through it are counted for ${esc(place)}. The printable A6 card with this QR is made on request: reply to this email.</p>` : "")
      + `<p>If this was not you, ignore this email: nothing is published and your address is not added to any list.</p><p>NomadSwipe</p>`;

    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: `Your ${city} request for ${place} on NomadSwipe`, text: lines.join("\n\n"), html }),
    });
    if (!r.ok) console.log("submission-created: Resend answered", r.status);
  } catch (e) { console.log("submission-created: failed", e && e.message); }
  return ok;
};
