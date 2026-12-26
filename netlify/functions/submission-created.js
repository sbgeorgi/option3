// Netlify runs this on every verified (non-spam) form submission. add-place, claim-place, venue-codes and creator-codes
// are first saved to Supabase (rpc submit_venue_request, table venue_requests). For venue requests it then sends ONE transactional
// email to the address the submitter typed: a thank-you with the city deck link and the venue's own install (QR) link.
// Language (B95829d): English, pt-BR or es-419, see localeOf. English output is the original text unchanged.
// Needs env RESEND_API_KEY and RESEND_FROM (a sender on a domain verified in Resend; none is verified for nomadswipe.com
// as of 2026-12-11). Either missing: log and return 200 without sending. Never cc/bcc, never a list.
//
// Fields read from the Netlify payload (payload.form_name, payload.data.*):
//   form_name    "add-place" or "claim-place" get the email; any other form sends none
//   email        recipient on add-place
//   business_email  recipient on claim-place
//   place_name   venue name (max 120 chars)
//   city         venue city (max 60 chars)
//   locale       optional hidden field, "pt-BR" or "es-419" (set by /pt/add-place.html and /es/add-place.html)
//   referrer     page the form was sent from; Netlify records it
//   bot-field    honeypot; any value means no email
// shortcut: field names assumed until the add-place/claim-place forms land; match them then (no form markup on main
// has business_email or referrer yet).
// Slug = slugify(place + " " + city), the same value tools/venue_card.py --slug must use for the venue QR link.
const VENUE_FORMS = { "add-place": "email", "claim-place": "business_email" }; // form name -> its email field
const SAVED_FORMS = ["add-place", "claim-place", "venue-codes", "creator-codes"];
const RPC = "https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/submit_venue_request";
const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU"; // public by design, same key as edge-functions/mcp.js
const EMAIL = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,255}$/;
const SITE = "https://nomadswipe.com";
const REPLY_TO = "support@nomadswipe.com";
const str = (v, n = 120) => (typeof v === "string" ? v.replace(/[\r\n\t]+/g, " ").trim().slice(0, n) : "");
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/\p{M}+/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

// Reply copy per language. subject/thanks take (place, city) when the venue is named, else the neutral line.
const COPY = {
  en: {
    hi: "Hi,", sign: "NomadSwipe", city: "city",
    thanks: (p, c) => `Thanks for sending ${p} (${c}) to NomadSwipe.`, thanksNeutral: "Thanks for your request on NomadSwipe.",
    deck: (c) => `The ${c} deck: `,
    qr: "Your own install link, for a QR code on a table card or a menu: ",
    qrNote: "The link opens NomadSwipe on Google Play.",
    card: "Print a free A5 guest card for your place, with a QR code: ",
    claimThanks: (p, c) => `We received your claim for ${p} (${c}).`, claimNeutral: "We received your claim on NomadSwipe.",
    confirm: "To confirm it, reply to this email from an address on your website's domain. No website of your own? If your place's card or public listing already links to your Instagram or Facebook page, reply and ask for a code to put in that page's bio for a day. Nothing changes until one of the two is done.",
    foot: "This is a one-time reply to your request.",
    subject: (p, c) => `Your ${c} request for ${p} on NomadSwipe`, subjectNeutral: "Thanks for your request on NomadSwipe",
  },
  "pt-BR": {
    hi: "Olá,", sign: "NomadSwipe", city: "cidade",
    thanks: (p, c) => `Obrigado por enviar ${p} (${c}) ao NomadSwipe.`, thanksNeutral: "Obrigado pelo seu pedido no NomadSwipe.",
    deck: (c) => `O guia de ${c} no NomadSwipe: `,
    qr: "Seu link de instalação próprio, para um QR code em um cartão de mesa ou cardápio: ",
    qrNote: "O link abre o NomadSwipe no Google Play.",
    card: "Imprima um cartão A5 grátis para os clientes do seu espaço, com QR code (página em inglês): ",
    claimThanks: (p, c) => `Recebemos sua solicitação sobre ${p} (${c}).`, claimNeutral: "Recebemos sua solicitação no NomadSwipe.",
    confirm: "Para confirmar, responda a este e-mail a partir de um endereço no domínio do seu site. Não tem site próprio? Se o cartão ou a ficha pública do seu lugar já tem link para a sua página no Instagram ou no Facebook, responda pedindo um código para deixar por um dia na bio dessa página. Nada muda até que uma das duas coisas seja feita.",
    foot: "Esta é uma resposta única ao seu pedido.",
    subject: (p, c) => `Seu pedido de ${c} para ${p} no NomadSwipe`, subjectNeutral: "Obrigado pelo seu pedido no NomadSwipe",
  },
  "es-419": {
    hi: "Hola,", sign: "NomadSwipe", city: "la ciudad",
    thanks: (p, c) => `Gracias por enviar ${p} (${c}) a NomadSwipe.`, thanksNeutral: "Gracias por tu solicitud en NomadSwipe.",
    deck: (c) => `La guía de ${c} en NomadSwipe: `,
    qr: "Tu propio enlace de instalación, para un código QR en una tarjeta de mesa o en el menú: ",
    qrNote: "El enlace abre NomadSwipe en Google Play.",
    card: "Imprime gratis una tarjeta A5 para los clientes de tu lugar, con código QR (página en inglés): ",
    claimThanks: (p, c) => `Recibimos tu solicitud sobre ${p} (${c}).`, claimNeutral: "Recibimos tu solicitud en NomadSwipe.",
    confirm: "Para confirmarla, responde a este correo desde una dirección en el dominio de tu sitio web. ¿No tienes sitio web propio? Si la tarjeta o la ficha pública de tu lugar ya enlaza a tu página de Instagram o Facebook, responde y pide un código para ponerlo un día en la biografía de esa página. Nada cambia hasta que hagas una de las dos cosas.",
    foot: "Esta es una respuesta única a tu solicitud.",
    subject: (p, c) => `Tu solicitud de ${c} para ${p} en NomadSwipe`, subjectNeutral: "Gracias por tu solicitud en NomadSwipe",
  },
};
// City -> language, used only when the form came from no on-site page (no guide, no /pt/ or /es/ form).
const CITY_LOCALE = { "rio-de-janeiro": "pt-BR", rio: "pt-BR", florianopolis: "pt-BR", "ciudad-de-mexico": "es-419", cdmx: "es-419", "mexico-city": "es-419" };
// shortcut: three deck cities mapped by hand, add a city here when its deck language is not English.

// Pages that are request forms or thank-you pages, never a city guide to link.
const NOT_GUIDES = ["/", "/index.html", "/thanks-add-place.html", "/thanks-claim-place.html", "/pt/add-place.html", "/es/add-place.html", "/pt/thanks-add-place.html", "/es/thanks-add-place.html"];
function sitePath(referrer) {
  try { const u = new URL(referrer); return u.origin === SITE ? u.pathname : ""; } catch { return ""; }
}
// The city guide page the form was sent from (Netlify records its address as data.referrer), else "".
// shortcut: any on-site page other than home and the form/thanks pages counts as a city guide, tighten when the guide URLs are fixed.
function guideUrl(referrer) {
  const p = sitePath(referrer);
  return p && !NOT_GUIDES.includes(p) && !p.startsWith("/for-") ? SITE + p : "";
}
// Reply language: the form's own locale field, else the /pt/ or /es/ page it was sent from, else (no on-site page) the city.
function localeOf(d, guide) {
  const own = str(d.locale, 10);
  if (Object.hasOwn(COPY, own)) return own;
  const p = sitePath(d.referrer);
  if (p.startsWith("/pt/")) return "pt-BR";
  if (p.startsWith("/es/")) return "es-419";
  const c = slug(str(d.city, 60));
  return !p && !guide && Object.hasOwn(CITY_LOCALE, c) ? CITY_LOCALE[c] : "en";
}

// Best effort: a failure is logged without personal data and never stops the reply email.
// An upload arrives as a URL, or an object holding one. Only an https URL goes on, never the file name, and only with the tick.
function photoNote(d) {
  if (!str(d.photo_ok)) return "";
  try {
    const u = new URL(d.photo?.url ?? d.photo);
    // quotes and brackets are encoded: a reviewer pastes this URL into SQL
    const href = u.href.replace(/[^\w.~:\/?=&%+-]/g, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"));
    return u.protocol === "https:" && !u.username && href.length <= 500 ? `Photo (OK to show): ${href}` : "";
  } catch (e) { return ""; }
}

async function save(form, d) {
  const note = photoNote(d); // goes into message, which partner_inbox shows
  const data = {
    email: str(form === "claim-place" ? d.business_email : d.email, 254),
    person_name: str(d.name),
    place_name: str(d.place_name || d.venue_name),
    city: str(d.city, 80),
    venue_type: str(d.venue_type, 60),
    link: str(d.maps_url || d.card_link || d.channel_url, 500),
    message: [str(d.message, note ? 1999 - note.length : 2000), note].filter(Boolean).join(" "),
    role: str(d.role, 40),
    hours: str(d.hours, 160),
    permanently_closed: str(d.permanently_closed, 3),
    owner_confirms: str(d.owner_confirms, 3),
    card_on_table: str(d.card_on_table, 60),
    audience_band: str(d.audience_band, 60),
    locale: str(d.locale, 10),
    page: str(sitePath(d.referrer), 200),
  };
  try {
    const r = await fetch(RPC, {
      method: "POST",
      signal: AbortSignal.timeout(1500), // the Resend call below may take 8 s of the function's 10
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_form_name: form, p_data: data }),
    });
    if (!r.ok) console.log("submission-created: save answered", r.status, form);
    else if ((await r.json()) !== true) console.log("submission-created: not saved (duplicate or over limit)", form);
  } catch (e) { console.log("submission-created: save failed", form, e && e.name); }
}

exports.handler = async (event) => {
  const ok = { statusCode: 200, body: "" };
  try {
    const p = JSON.parse(event.body || "{}").payload || {};
    // Netlify keeps one field list per form name; the forms with a photo field have their own name and are the same request.
    if (p.form_name === "add-place-photo") p.form_name = "add-place";
    const d = p.data || {};
    if (str(d["bot-field"])) return ok;
    if (SAVED_FORMS.includes(p.form_name)) await save(p.form_name, d);
    if (!Object.hasOwn(VENUE_FORMS, p.form_name)) return ok;
    const field = VENUE_FORMS[p.form_name];
    const to = str(d[field], 254);
    if (!EMAIL.test(to)) return ok;
    const key = process.env.RESEND_API_KEY, from = process.env.RESEND_FROM;
    if (!key || !from) { console.log("submission-created: RESEND_API_KEY or RESEND_FROM not set, no email sent"); return ok; }

    const place = str(d.place_name), city = str(d.city, 60), named = !!(place && city);
    const guide = guideUrl(d.referrer);
    const t = COPY[localeOf(d, guide)];
    const link = guide ? `${t.deck(city || t.city)}${guide}` : `NomadSwipe: ${SITE}/`;
    const id = named ? slug(`${place} ${city}`) : "";
    const dest = slug(city);  // go.js turns ?d= into nsdest=, so the app opens the venue's city after install
    const qr = id.length >= 3 ? `${SITE}/go/play/venue/${id}${dest ? `?d=${dest}` : ""}` : "";
    // A claim gets the confirm step instead of the add-a-place copy; no guest card for a closed or removed place.
    const claim = p.form_name === "claim-place";
    const gone = claim && !!(str(d.permanently_closed) || str(d.message));
    const card = named && !gone ? `${SITE}/for-hosts.html?${new URLSearchParams({ city, name: place })}` : "";
    const thanks = claim ? (named ? t.claimThanks(place, city) : t.claimNeutral) : named ? t.thanks(place, city) : t.thanksNeutral;
    // Paste-ready text, only with a QR link: a 3-line guest welcome and a Google Business Profile post (<= 300 chars).
    const welcome = qr ? [`Welcome to ${place}!`, `Planning what to do in ${city}? NomadSwipe helps you find places to go.`, `Install it on Google Play: ${qr} (venue code: ${id})`].join("\n") : "";
    const gbpShort = `Plan your stay in ${city} with NomadSwipe on Google Play: ${qr}`, gbpCore = `${gbpShort} (code ${id})`;
    const gbp = qr ? [`${place}: ${gbpCore}`, gbpCore, gbpShort].find((s) => s.length <= 300) || "" : "";
    const wHead = "Paste this at your check-in desk or in your house manual:", gHead = "Paste this into a Google Business Profile post:";
    const extras = qr && !claim;
    const lines = [t.hi, thanks];
    if (claim) lines.push(t.confirm);
    lines.push(link);
    if (extras) lines.push(`${t.qr}${qr}\n${t.qrNote}`, `${wHead}\n${welcome}`, `${gHead}\n${gbp}`);
    if (card) lines.push(`${t.card}${card}`);
    lines.push(t.foot, t.sign);
    const linkHtml = guide ? `${esc(t.deck(city || t.city))}<a href="${esc(guide)}">${esc(guide)}</a>` : `NomadSwipe: <a href="${SITE}/">${SITE}/</a>`;
    const html = `<p>${t.hi}</p><p>${esc(thanks)}</p>` + (claim ? `<p>${esc(t.confirm)}</p>` : "") + `<p>${linkHtml}</p>`
      + (extras ? `<p>${t.qr}<a href="${esc(qr)}">${esc(qr)}</a><br>${t.qrNote}</p>` : "")
      + (extras ? `<p>${wHead}<br>${esc(welcome).replace(/\n/g, "<br>")}</p><p>${gHead}<br>${esc(gbp)}</p>` : "")
      + (card ? `<p>${t.card}<a href="${esc(card)}">${esc(card)}</a></p>` : "")
      + `<p>${t.foot}</p><p>${t.sign}</p>`;

    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], reply_to: REPLY_TO, subject: named ? t.subject(place, city) : t.subjectNeutral, text: lines.join("\n\n"), html }),
    });
    if (!r.ok) console.log("submission-created: Resend answered", r.status);
  } catch (e) { console.log("submission-created: failed", e && e.message); }
  return ok;
};
