// Run: node --test tests/form-save.test.js
// A partner form must reach the save function and never look saved when it was not (Bb30670).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
const root = path.join(__dirname, "..");
const mod = import(pathToFileURL(path.join(root, "netlify/edge-functions/form-save.js")));
const SITE = "https://nomadswipe.com";
const real = globalThis.fetch;

async function post(page, fields, { answer = () => new Response("true"), headers = {}, urlencoded } = {}) {
  const { default: run } = await mod;
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push(JSON.parse(init.body)); return answer(); };
  try {
    let body = new FormData();
    for (const [k, v] of Object.entries(fields)) body.append(k, v);
    if (urlencoded) body = new URLSearchParams(fields);
    const res = await run(new Request(SITE + page, { method: "POST", body, headers: { origin: SITE, referer: SITE + "/for-cafes.html", ...headers } }), {});
    return { res, calls, to: res.headers.get("location") };
  } finally { globalThis.fetch = real; }
}
const ADD = { "form-name": "add-place-photo", place_name: "Casa Azul", city: "Lisbon", venue_type: "cafe", maps_url: "https://maps.app/x", hours: "Mon 8-17" };

test("a request is saved and lands on the thank-you page", async () => {
  const { res, calls, to } = await post("/thanks-add-place.html", { ...ADD, email: "a@b.co", message: "hi\nthere" });
  assert.equal(res.status, 303);
  assert.equal(to, "/thanks-add-place.html");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].p_form_name, "add-place");
  const d = calls[0].p_data;
  assert.deepEqual([d.place_name, d.city, d.email, d.message, d.link, d.page], ["Casa Azul", "Lisbon", "a@b.co", "hi there", "https://maps.app/x", "/for-cafes.html"]);
});

test("a 7 MB photo: the fields on both sides of it are saved and the page says the photo is not kept", async () => {
  const photo = new File([new Uint8Array(7 * 1024 * 1024).fill(65)], "a.jpg", { type: "image/jpeg" });
  const { calls, to } = await post("/pt/thanks-add-place.html", { ...ADD, photo, photo_ok: "yes", email: "a@b.co", message: "depois da foto" });
  assert.equal(to, "/pt/thanks-add-place.html#no-photo");
  assert.deepEqual([calls[0].p_data.place_name, calls[0].p_data.email, calls[0].p_data.message], ["Casa Azul", "a@b.co", "depois da foto"]);
  const none = await post("/thanks-add-place.html", { ...ADD, photo: new File([], "", { type: "application/octet-stream" }) });
  assert.equal(none.to, "/thanks-add-place.html");
});

test("a tourism office's list is saved as one request, places kept apart [Baf5f90]", async () => {
  const { calls, to } = await post("/thanks-add-place.html", { "form-name": "add-place-list", place_name: "Visit Porto", city: "Porto", venue_type: "place-list", message: " Livraria Lello\r\n\r\nhttps://maps.app/x \r\nBolhão | Porto\r\n" }, { urlencoded: true });
  assert.equal(to, "/thanks-add-place.html");
  assert.equal(calls[0].p_form_name, "add-place");
  const d = calls[0].p_data;
  assert.deepEqual([d.place_name, d.city, d.venue_type, d.message], ["Visit Porto", "Porto", "place-list", "Livraria Lello | https://maps.app/x | Bolhão / Porto"]);
  // 1,800 typed characters can pass 2,000 once joined: say so, never save half a list
  const long = await post("/thanks-add-place.html", { "form-name": "add-place-list", place_name: "Visit Porto", city: "Porto", venue_type: "place-list", message: Array(130).fill("Cafe de Porto").join("\r\n") }, { urlencoded: true });
  assert.deepEqual([long.calls.length, long.to], [0, "/thanks-add-place.html#not-saved"]);
  const blank = await post("/thanks-add-place.html", { "form-name": "add-place-list", place_name: "Visit Porto", city: "Porto", venue_type: "place-list", message: " \r\n " }, { urlencoded: true });
  assert.deepEqual([blank.calls.length, blank.to], [0, "/thanks-add-place.html#not-saved"]);
  const html = fs.readFileSync(path.join(root, "for-tourism-offices.html"), "utf8");
  const [form] = html.match(/<form[^>]*name="add-place-list"[\s\S]*?<\/form>/);
  for (const n of ["form-name", "venue_type", "bot-field", "place_name", "city", "email", "message"]) assert.ok(form.includes('name="' + n + '"'), n);
});

test("plain forms work too, and the source stays with the request", async () => {
  const { calls, to } = await post("/thanks-venue-codes.html?lang=pt", { "form-name": "venue-codes", src: "pt-venue", venue_name: "Bar & Co", city: "Rio", email: "a@b.co" }, { urlencoded: true });
  assert.equal(calls[0].p_data.place_name, "Bar & Co");
  assert.equal(calls[0].p_data.page, "/for-cafes.html?src=pt-venue");
  assert.equal(to, "/thanks-venue-codes.html?lang=pt");
});

test("a request that was not saved never looks like success", async () => {
  for (const answer of [() => new Response("no", { status: 500 }), () => { throw new TypeError("down"); }])
    assert.equal((await post("/thanks-add-place.html", ADD, { answer })).to, "/thanks-add-place.html#not-saved");
  assert.equal((await post("/thanks-add-place.html", { "form-name": "other" })).to, "/thanks-add-place.html#not-saved");
  assert.equal((await post("/thanks-add-place.html", ADD, { answer: () => new Response("false") })).to, "/thanks-add-place.html#not-new");
});

test("bots and other sites save nothing", async () => {
  const bot = await post("/thanks-add-place.html", { ...ADD, "bot-field": "x" });
  assert.equal(bot.calls.length, 0);
  assert.equal(bot.to, "/thanks-add-place.html");
  const other = await post("/thanks-add-place.html", ADD, { headers: { origin: "https://evil.example" } });
  assert.equal(other.res.status, 403);
  assert.equal(other.calls.length, 0);
});

test("reading the page passes through, with the marker header", async () => {
  const { default: run } = await mod;
  const res = await run(new Request(SITE + "/thanks-add-place.html"), { next: async () => new Response("<h1>Thanks</h1>", { headers: { "content-type": "text/html" } }) });
  assert.equal(res.headers.get("x-ns-form"), "save");
  assert.equal(res.headers.get("content-type"), "text/html");
  assert.equal(await res.text(), "<h1>Thanks</h1>");
});

test("same saved fields as submission-created.js", async () => {
  const all = { place_name: "P", venue_name: "V", city: "C", email: "a@b.co", business_email: "b@b.co", name: "N", venue_type: "cafe", card_link: "https://c.co",
    channel_url: "https://y.co", message: "m", role: "owner", hours: "8-9", permanently_closed: "yes", owner_confirms: "yes", card_on_table: "yes", audience_band: "1k", locale: "pt-BR" };
  const { handler } = require("../netlify/functions/submission-created.js");
  for (const form of ["add-place", "claim-place", "venue-codes", "creator-codes"]) {
    const { calls } = await post("/thanks-add-place.html", { "form-name": form, ...all });
    const old = [];
    globalThis.fetch = async (url, init) => { old.push(JSON.parse(init.body)); return new Response("true"); };
    try { await handler({ body: JSON.stringify({ payload: { form_name: form, data: { ...all, referrer: SITE + "/for-cafes.html" } } }) }); } finally { globalThis.fetch = real; }
    assert.deepEqual(calls[0], old[0], form);
  }
});

test("every form that posts to a thank-you page is covered, and that page has its notes", async () => {
  const { config } = await mod;
  const files = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith(".html") && !f.includes("node_modules"));
  let forms = 0;
  for (const f of files) for (const [tag] of fs.readFileSync(path.join(root, f), "utf8").matchAll(/<form[^>]*data-netlify[^>]*>/g)) {
    const action = tag.match(/action="([^"]+)"/)[1];
    forms++;
    assert.ok(config.path.includes(action), f + " " + action);
  }
  assert.ok(forms >= 30, String(forms));
  for (const p of config.path) {
    const page = fs.readFileSync(path.join(root, p), "utf8");
    assert.match(page, /<p id="not-saved" class="ns-note">/, p);
    assert.match(page, /<p id="not-new" class="ns-note">/, p);
    if (p.includes("add-place")) assert.match(page, /<p id="no-photo" class="ns-note">/, p);
  }
});
