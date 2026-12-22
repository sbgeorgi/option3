// node --test netlify/functions/submission-created.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { handler } = createRequire(import.meta.url)("./submission-created.js");

const ev = (form_name, data) => ({ body: JSON.stringify({ payload: { form_name, data } }) });
const VENUE = { place_name: "Cafe <Sol>", city: "Lisbon", email: "owner@example.com", referrer: "https://nomadswipe.com/alternatives/lisbon-2-day-itinerary.html" };

// Runs the handler with a stubbed fetch and env; returns the result and the Resend calls made.
async function run(event, env = { RESEND_API_KEY: "k", RESEND_FROM: "NomadSwipe <hello@example.org>" }) {
  const realFetch = globalThis.fetch, saved = { ...process.env }, calls = [];
  delete process.env.RESEND_API_KEY; delete process.env.RESEND_FROM; Object.assign(process.env, env);
  globalThis.fetch = async (url, opts) => { calls.push({ url: String(url), opts, body: JSON.parse(opts.body) }); return { ok: true, status: 200 }; };
  const log = console.log; console.log = () => {};
  try { return { res: await handler(event), calls }; }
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
  assert.match(text, /\/go\/play\/venue\/cafe-sol-florianopolis\n/);
  assert.match(text, /Esta é uma resposta única ao seu pedido\./);
  assert.ok(!/add-place|Hi,|Thanks/.test(text + html));
});

test("es-419 by referrer path alone, claim-place too", async () => {
  const { calls } = await run(ev("claim-place", { place_name: "Hostal Roma", city: "Ciudad de México", business_email: "a@example.mx", referrer: "https://nomadswipe.com/es/add-place.html" }));
  const { subject, text } = calls[0].body;
  assert.equal(subject, "Tu solicitud de Ciudad de México para Hostal Roma en NomadSwipe");
  assert.match(text, /^Hola,\n\nGracias por enviar Hostal Roma \(Ciudad de México\) a NomadSwipe\./);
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
