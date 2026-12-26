// node --test netlify/tests/submission-created.test.mjs (not in netlify/functions: Netlify deploys every file there as a function)
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { handler } = createRequire(import.meta.url)("../functions/submission-created.js");

const ev = (form_name, data) => ({ body: JSON.stringify({ payload: { form_name, data } }) });
const VENUE = { place_name: "Cafe <Sol>", city: "Lisbon", email: "owner@example.com", referrer: "https://nomadswipe.com/alternatives/lisbon-2-day-itinerary.html" };

// Runs the handler with a stubbed fetch and env; returns the result, the Resend calls, the save calls and the log.
async function run(event, env = { RESEND_API_KEY: "k", RESEND_FROM: "NomadSwipe <hello@example.org>" }, rpc = () => ({ ok: true, status: 200, json: async () => true })) {
  const realFetch = globalThis.fetch, saved = { ...process.env }, calls = [], saves = [], logs = [];
  delete process.env.RESEND_API_KEY; delete process.env.RESEND_FROM; Object.assign(process.env, env);
  globalThis.fetch = async (url, opts) => {
    const call = { url: String(url), opts, body: JSON.parse(opts.body) };
    if (call.url.includes("/rpc/")) { saves.push(call); return rpc(); }
    calls.push(call); return { ok: true, status: 200 };
  };
  const log = console.log; console.log = (...a) => logs.push(a.join(" "));
  try { return { res: await handler(event), calls, saves, logs }; }
  finally { globalThis.fetch = realFetch; console.log = log; process.env = saved; }
}

test("add-place with a valid email sends one mail to that address only", async () => {
  const { res, calls } = await run(ev("add-place", VENUE));
  assert.equal(res.statusCode, 200);
  assert.equal(calls.length, 1);
  const c = calls[0];
  assert.equal(c.url, "https://api.resend.com/emails");
  assert.equal(c.opts.headers.Authorization, "Bearer k");
  assert.deepEqual(c.body.to, ["owner@example.com"]);
  assert.ok(!("cc" in c.body) && !("bcc" in c.body));
  assert.equal(c.body.from, "NomadSwipe <hello@example.org>");
  assert.match(c.body.subject, /Lisbon/);
  assert.match(c.body.text, /https:\/\/nomadswipe\.com\/alternatives\/lisbon-2-day-itinerary\.html/);
  assert.match(c.body.text, /https:\/\/nomadswipe\.com\/go\/play\/venue\/cafe-sol-lisbon/);
  assert.ok(c.body.html.includes("Cafe &lt;Sol&gt;") && !c.body.html.includes("<Sol>"));
});

test("reply carries a 3-line guest welcome and a <=300-char Google post, both with the venue code and QR link", async () => {
  const { calls } = await run(ev("add-place", VENUE));
  const t = calls[0].body.text, qr = "https://nomadswipe.com/go/play/venue/cafe-sol-lisbon";
  const welcome = t.split("Paste this at your check-in desk or in your house manual:\n")[1].split("\n\n")[0].split("\n");
  assert.equal(welcome.length, 3);
  assert.equal(welcome[0], "Welcome to Cafe <Sol>!");
  assert.ok(welcome[2].includes(qr) && welcome[2].includes("venue code: cafe-sol-lisbon"));
  const gbp = t.split("Paste this into a Google Business Profile post:\n")[1].split("\n\n")[0];
  assert.ok(gbp.length <= 300 && gbp.includes(qr) && gbp.includes("code cafe-sol-lisbon"));
  assert.ok(calls[0].body.html.includes("Welcome to Cafe &lt;Sol&gt;!<br>"));
  // worst-case field lengths stay within 300
  const big = await run(ev("add-place", { ...VENUE, place_name: "P".repeat(120), city: "C".repeat(60) }));
  const g = big.calls[0].body.text.split("Paste this into a Google Business Profile post:\n")[1].split("\n\n")[0];
  assert.ok(g.length <= 300 && g.includes("/venue/" + "p".repeat(60)));
  // no QR link, no blocks
  const none = await run(ev("add-place", { email: "o@example.com" }));
  assert.ok(!/Paste this/.test(none.calls[0].body.text));
});

test("claim-place uses business_email", async () => {
  const { calls } = await run(ev("claim-place", { place_name: "Hostel X", city: "Amsterdam", business_email: "b@example.com", email: "wrong@example.com" }));
  assert.deepEqual(calls[0].body.to, ["b@example.com"]);
});

test("foreign referrer falls back to the site home", async () => {
  const { calls } = await run(ev("add-place", { ...VENUE, referrer: "https://evil.example/x" }));
  const t = calls[0].body.text;
  assert.match(t, /NomadSwipe: https:\/\/nomadswipe\.com\/\n/);
  assert.ok(!/deck/.test(t));
});

test("other form names send nothing", async () => {
  assert.equal((await run(ev("contact", VENUE))).calls.length, 0);
});

test("inherited object keys as form_name send nothing", async () => {
  for (const name of ["__proto__", "constructor", "hasOwnProperty"])
    assert.equal((await run(ev(name, { ...VENUE, [String({}[name])]: "owner@example.com" }))).calls.length, 0, name); // key the old lookup would read
});

test("missing place or city: no fallbacks, no QR block, neutral wording", async () => {
  for (const miss of [{ place_name: "" }, { city: "" }, { place_name: "  ", city: "" }]) {
    const { calls } = await run(ev("add-place", { ...VENUE, ...miss }));
    const { subject, text, html } = calls[0].body;
    assert.equal(subject, "Thanks for your request on NomadSwipe");
    assert.match(text, /Thanks for your request on NomadSwipe\./);
    for (const s of [subject, text, html]) assert.ok(!/your place|your city|\/venue\//i.test(s), s);
  }
});

test("copy says deck only for a guide page, makes no unsourced claims, one-time footer", async () => {
  const { text } = (await run(ev("add-place", VENUE))).calls[0].body;
  assert.match(text, /The Lisbon deck: https:\/\/nomadswipe\.com\/alternatives\//);
  assert.match(text, /The link opens NomadSwipe on Google Play\./);
  assert.match(text, /This is a one-time reply to your request\./);
  assert.ok(!/by hand|counted|any list/.test(text));
});

test("missing, bad or multi-address emails send nothing", async () => {
  for (const email of ["", "nope", "a@b.com, c@d.com", "a b@c.com", "x@y.com\nBcc: z@y.com"])
    assert.equal((await run(ev("add-place", { ...VENUE, email }))).calls.length, 0, email);
  const { email, ...noEmail } = VENUE;
  assert.equal((await run(ev("add-place", noEmail))).calls.length, 0);
});

test("filled honeypot sends nothing", async () => {
  assert.equal((await run(ev("add-place", { ...VENUE, "bot-field": "x" }))).calls.length, 0);
});

test("no key or no sender: 200 and no call", async () => {
  for (const env of [{}, { RESEND_API_KEY: "k" }, { RESEND_FROM: "a@b.org" }]) {
    const { res, calls } = await run(ev("add-place", VENUE), env);
    assert.equal(res.statusCode, 200);
    assert.equal(calls.length, 0);
  }
});

test("garbage body and Resend failure still answer 200", async () => {
  assert.equal((await run({ body: "{not json" })).res.statusCode, 200);
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("down"); };
  process.env.RESEND_API_KEY = "k"; process.env.RESEND_FROM = "a@b.org";
  const log = console.log; console.log = () => {};
  try { assert.equal((await handler(ev("add-place", VENUE))).statusCode, 200); }
  finally { globalThis.fetch = realFetch; console.log = log; delete process.env.RESEND_API_KEY; delete process.env.RESEND_FROM; }
});

// B95829d: reply language
const PT = { place_name: "Café Sol", city: "Florianópolis", email: "dono@example.com.br", referrer: "https://nomadswipe.com/pt/add-place.html", locale: "pt-BR" };

test("pt-BR form: Portuguese reply, accent-safe slug, form page is not linked as a guide", async () => {
  const { calls } = await run(ev("add-place", PT));
  const { subject, text, html } = calls[0].body;
  assert.equal(subject, "Seu pedido de Florianópolis para Café Sol no NomadSwipe");
  assert.match(text, /^Olá,\n\nObrigado por enviar Café Sol \(Florianópolis\) ao NomadSwipe\./);
  assert.match(text, /NomadSwipe: https:\/\/nomadswipe\.com\/\n/);
  assert.match(text, /\/go\/play\/venue\/cafe-sol-florianopolis\?d=florianopolis\n/);
  assert.match(text, /Esta é uma resposta única ao seu pedido\./);
  assert.ok(!/add-place|Hi,|Thanks/.test(text + html));
});

test("es-419 by referrer path alone, claim-place too", async () => {
  const { calls } = await run(ev("claim-place", { place_name: "Hostal Roma", city: "Ciudad de México", business_email: "a@example.mx", referrer: "https://nomadswipe.com/es/add-place.html" }));
  const { subject, text } = calls[0].body;
  assert.equal(subject, "Tu solicitud de Ciudad de México para Hostal Roma en NomadSwipe");
  assert.match(text, /^Hola,\n\nRecibimos tu solicitud sobre Hostal Roma \(Ciudad de México\)\.\n\nPara confirmarla, responde/);
  assert.match(text, /Esta es una respuesta única a tu solicitud\./);
});

test("city decides the language only when no on-site page sent the form", async () => {
  const none = { place_name: "Bar Z", city: "Rio de Janeiro", email: "z@example.com" };
  assert.match((await run(ev("add-place", none))).calls[0].body.text, /^Olá,/);
  assert.match((await run(ev("add-place", { ...none, city: "CDMX", referrer: "https://evil.example/x" }))).calls[0].body.text, /^Hola,/);
  // an English city guide the venue read stays English even for a mapped city
  const en = await run(ev("add-place", { ...none, city: "Mexico City", referrer: "https://nomadswipe.com/alternatives/how-to-plan-a-trip-to-mexico-city.html" }));
  assert.match(en.calls[0].body.text, /^Hi,/);
  assert.match(en.calls[0].body.text, /The Mexico City deck: https:\/\/nomadswipe\.com\/alternatives\//);
});

test("unknown or inherited locale values fall back to English", async () => {
  for (const locale of ["fr", "__proto__", "constructor", "toString", 5])
    assert.match((await run(ev("add-place", { ...VENUE, locale }))).calls[0].body.text, /^Hi,/, String(locale));
});

test("pt-BR copy names the guide page and escapes the venue name", async () => {
  const { calls } = await run(ev("add-place", { ...PT, place_name: "A&B <x>", referrer: "https://nomadswipe.com/pt/guia-rio.html" }));
  const { text, html } = calls[0].body;
  assert.match(text, /O guia de Florianópolis no NomadSwipe: https:\/\/nomadswipe\.com\/pt\/guia-rio\.html/);
  assert.ok(html.includes("A&amp;B &lt;x&gt;") && !html.includes("<x>"));
});

test("the four forms are saved with their fields, also without Resend env", async () => {
  const cases = [
    ["add-place", { place_name: "Cafe", city: "Lisbon", venue_type: "cafe", maps_url: "https://m", email: "a@x.com", message: "hi" },
      { email: "a@x.com", place_name: "Cafe", link: "https://m", venue_type: "cafe", message: "hi" }],
    ["claim-place", { place_name: "Cafe", city: "Lisbon", business_email: "b@x.com", role: "owner", card_link: "https://c", hours: "9-5", permanently_closed: "yes", owner_confirms: "yes" },
      { email: "b@x.com", link: "https://c", role: "owner", hours: "9-5", permanently_closed: "yes", owner_confirms: "yes" }],
    ["venue-codes", { venue_name: "Bar", city: "Rio", venue_type: "bar", card_on_table: "yes", email: "v@x.com" },
      { place_name: "Bar", card_on_table: "yes", email: "v@x.com" }],
    ["creator-codes", { name: "Cy Day", channel_url: "https://y", audience_band: "1k-10k", email: "c@x.com" },
      { person_name: "Cy Day", link: "https://y", audience_band: "1k-10k", email: "c@x.com" }],
  ];
  for (const [form, data, want] of cases) {
    const { saves } = await run(ev(form, { ...data, ip: "1.2.3.4", user_agent: "UA" }), {});
    assert.equal(saves.length, 1, form);
    assert.match(saves[0].url, /\/rpc\/submit_venue_request$/);
    assert.equal(saves[0].body.p_form_name, form);
    for (const [k, v] of Object.entries(want)) assert.equal(saves[0].body.p_data[k], v, `${form} ${k}`);
    assert.ok(!/1\.2\.3\.4|"UA"/.test(saves[0].opts.body), form);
  }
});

test("a failed save still returns 200, sends the reply and logs no personal data", async () => {
  for (const rpc of [() => { throw new Error("boom owner@example.com"); }, () => ({ ok: false, status: 404 }), () => ({ ok: true, status: 200, json: async () => false })]) {
    const { res, calls, logs } = await run(ev("add-place", VENUE), undefined, rpc);
    assert.equal(res.statusCode, 200);
    assert.equal(calls.length, 1);
    assert.equal(logs.length, 1);
    assert.ok(!/@|Cafe|Lisbon/.test(logs[0]), logs[0]);
  }
});

test("honeypot and unknown forms are not saved", async () => {
  for (const event of [ev("add-place", { ...VENUE, "bot-field": "x" }), ev("venue-codes", { email: "v@x.com", "bot-field": "x" }), ev("contact", VENUE), ev("constructor", VENUE)])
    assert.equal((await run(event)).saves.length, 0);
});

// B76545a, Badab25: confirm step for claims, prefilled guest-card link instead of an email request
test("venue mail links the prefilled guest card, encoded and escaped, with reply_to", async () => {
  for (const locale of [undefined, "pt-BR", "es-419"]) {
    const { calls } = await run(ev("add-place", { ...VENUE, place_name: "A&B <x>?#", city: "São Paulo", locale }));
    const { text, html, reply_to } = calls[0].body;
    const card = "https://nomadswipe.com/for-hosts.html?city=S%C3%A3o+Paulo&name=A%26B+%3Cx%3E%3F%23";
    assert.equal(reply_to, "support@nomadswipe.com");
    assert.ok(text.includes(card), text);
    assert.ok(html.includes(`href="${card.replace("&", "&amp;")}"`), html);
    assert.ok(!/A6|reply to this email|responda a este|responde a este correo/.test(text + html));
  }
});

test("claim-place asks to reply from the website domain and drops the add-a-place copy", async () => {
  const claim = { place_name: "Hostel <X>", city: "Amsterdam", business_email: "b@example.com", referrer: "https://nomadswipe.com/for-hostels.html" };
  const { text, html, reply_to } = (await run(ev("claim-place", claim))).calls[0].body;
  assert.equal(reply_to, "support@nomadswipe.com");
  assert.match(text, /We received your claim for Hostel <X> \(Amsterdam\)\./);
  assert.match(text, /reply to this email from an address on your website's domain\. .*your Instagram or Facebook page, reply and ask for a code .*Nothing changes until one of the two is done\./);
  assert.ok(html.includes("Hostel &lt;X&gt;") && !html.includes("<X>") && html.includes("Nothing changes until one of the two is done."));
  assert.match(text, /for-hosts\.html\?city=Amsterdam&name=Hostel\+%3CX%3E/);
  assert.ok(!/Thanks for sending|Paste this|\/go\/play\/venue|deck: |for-hostels/.test(text + html), text);
  // closed or removal request: no guest card
  for (const extra of [{ permanently_closed: "yes" }, { message: "Remove my place" }])
    assert.ok(!/for-hosts/.test((await run(ev("claim-place", { ...claim, ...extra }))).calls[0].body.text));
});

test("buyer pages are not linked as city guides", async () => {
  for (const page of ["for-cafes.html", "for-coworking", "for-hostels.html", "for-tourism-offices"]) {
    const { text } = (await run(ev("add-place", { ...VENUE, referrer: `https://nomadswipe.com/${page}` }))).calls[0].body;
    assert.match(text, /NomadSwipe: https:\/\/nomadswipe\.com\/\n/, page);
  }
});

test("an uploaded photo goes into message only as an https URL, and only with the permission tick", async () => {
  const stored = async (extra) => (await run(ev("add-place", { ...VENUE, message: "hi", ...extra }), {})).saves[0].body.p_data;
  const url = "https://files.example.org/up/abc/photo.jpg";
  for (const photo of [url, { url, filename: "<b>evil</b>.jpg", type: "image/jpeg", size: 9 }]) {
    const data = await stored({ photo, photo_ok: "yes", hours: "9-5" });
    assert.equal(data.message, `hi Photo (OK to show): ${url}`);
    assert.equal(data.hours, "9-5");
    assert.ok(!JSON.stringify(data).includes("evil"));
  }
  // No photo, no tick, or not an https URL: stored exactly as a request without one.
  const plain = await stored({});
  assert.equal(plain.message, "hi");
  for (const extra of [{ photo: url }, { photo_ok: "yes" }, { photo: "", photo_ok: "yes" }, { photo: "photo.jpg", photo_ok: "yes" },
    { photo: "http://files.example.org/a.jpg", photo_ok: "yes" }, { photo: "javascript:alert(1)", photo_ok: "yes" }, { photo: { filename: url }, photo_ok: "yes" }]) {
    assert.deepEqual(await stored(extra), plain, JSON.stringify(extra));
  }
  // A long message is cut, never the URL (the database keeps 2000 characters).
  const long = await stored({ message: "x".repeat(5000), photo: url, photo_ok: "yes" });
  assert.equal(long.message.length, 2000);
  assert.ok(long.message.endsWith(url));
});

test("the photo form is saved and answered as add-place", async () => {
  const photo = { photo: "https://files.example.org/a.jpg", photo_ok: "yes", locale: "" };
  const [a, b] = [await run(ev("add-place", { ...VENUE, ...photo })), await run(ev("add-place-photo", { ...VENUE, ...photo }))];
  assert.equal(b.saves.length, 1);
  assert.equal(b.saves[0].body.p_form_name, "add-place");
  assert.deepEqual(b.saves[0].body, a.saves[0].body);
  assert.equal(b.calls.length, 1);
  assert.deepEqual(b.calls[0].body, a.calls[0].body);
});

test("a photo URL cannot carry quotes, brackets or a login into the reviewer's SQL", async () => {
  const send = async (photo) => (await run(ev("add-place-photo", { ...VENUE, photo, photo_ok: "yes" }))).saves[0].body;
  const bad = JSON.stringify(await send("https://files.example.org/a','[]'::jsonb);drop--"));
  assert.ok(!/[';()\[\]]/.test(bad.match(/OK to show\): ([^"]*)/)[1]), bad);
  assert.ok(bad.includes("https://files.example.org/a%27%2c%27%5b%5d%27"), bad);
  assert.ok(!JSON.stringify(await send("https://user@files.example.org/a.jpg")).includes("OK to show"));
});
