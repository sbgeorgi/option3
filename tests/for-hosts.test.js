// Run: node --test tests/for-hosts.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { slugify, hostSlug, hostLink, cardText, langFor, fromQuery, BASE } = require("../for-hosts.js");
const destSlug = require("../static/ns/dest.js").slug;
const SLUG = /^[a-z0-9-]{1,80}$/; // go.js

test("host slugs always pass go.js SLUG, so the scan is counted", () => {
  for (const [c, n] of [["Lisbon", ""], ["São Paulo", "Casa Azul!"], ["New York City", "Apt #4B"], ["x".repeat(70), "y".repeat(30)], ["Zürich", "--"]]) {
    const s = hostSlug(c, n);
    assert.match(s, SLUG, `${c}|${n} -> ${s}`);
  }
  assert.equal(hostSlug("São Paulo", "Casa Azul!"), "sao-paulo-casa-azul");
  assert.equal(hostSlug("!!!", ""), "");
  assert.ok("host".match(/^[a-z0-9]{2,12}$/) && BASE === "https://nomadswipe.com/go/app/host/"); // go.js PLACE
});

async function referrer(link) {
  const go = (await import(require("node:url").pathToFileURL(__dirname + "/../netlify/edge-functions/go.js"))).default;
  const ua = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
  const r = await go(new Request(link, { headers: { "user-agent": ua } }), {});
  return new URLSearchParams(new URL(r.headers.get("location")).searchParams.get("referrer"));
}

test("the card link opens its city after install and keeps the counted slug", async () => {
  const d = JSON.parse(fs.readFileSync(__dirname + "/../data/host-card-places.json", "utf8"));
  for (const c of [...Object.keys(d.cities), "São Paulo"]) {
    const link = hostLink(c, "Casa Azul"), ref = await referrer(link);
    assert.equal(new URL(link).pathname, "/go/app/host/" + hostSlug(c, "Casa Azul"));
    assert.equal(ref.get("nsdest"), c === "Bali" ? "denpasar" : destSlug(c) || null, c); // the app's only "Bali" is in Cameroon (go.js APP_CITY)
    assert.equal(ref.get("utm_campaign"), hostSlug(c, "Casa Azul"), c);
    assert.equal(ref.get("utm_medium"), "host", c);
  }
});

test("a typed city gets the app's own spelling, or no city at all", () => {
  assert.ok(hostLink("New York", "").endsWith("/new-york?d=new-york-city") && hostLink("Lisboa", "").endsWith("/lisboa?d=lisbon") && hostLink("Nova York", "").endsWith("?d=new-york-city") && hostLink("Madri", "").endsWith("?d=madrid"));
  assert.ok(hostLink("Valencia", "").endsWith("/valencia")); // the app's first Valencia is in Venezuela
  const { cityLink, agentLink } = require("../for-travel-agents.js");
  assert.equal(cityLink("Valencia", ""), agentLink("Valencia", ""));
  assert.ok(cityLink("Lisboa", "").endsWith("&d=lisbon"));
});

test("the card speaks the guest's language: preset from the city, every string translated, names kept as typed (B6c5f90)", () => {
  assert.deepEqual(["Mexico City", "Bogotá", "São Paulo", "Lisbon", ""].map(langFor), ["es", "es", "pt", "en", "en"]);
  const en = cardText("en", "Mexico City", "Casa $& Azul", "u"), es = cardText("es", "Mexico City", "Casa $& Azul", "u"), pt = cardText("pt", "Mexico City", "Casa", "u");
  assert.equal(en.hiAt, "Welcome to Casa $& Azul");
  assert.equal(es.hiAt, "Casa $& Azul te da la bienvenida");
  assert.equal(es.title, "12 lugares para probar en Ciudad de México");
  assert.equal(pt.scan, "Escaneie e deslize pelos lugares da Cidade do México");
  const rio = cardText("pt", "Rio de Janeiro", "", "u"), sp = cardText("pt", "São Paulo", "", "u");
  assert.equal(rio.title, "12 lugares para conhecer no Rio de Janeiro");
  assert.ok(rio.lead.includes("reais no Rio de Janeiro,") && rio.scan.endsWith("lugares do Rio de Janeiro"));
  assert.ok(sp.title.endsWith("em São Paulo") && sp.scan.endsWith("de São Paulo"));
  assert.equal(pt.lang, "pt-BR");
  for (const k of Object.keys(en).filter((k) => k !== "lang")) assert.ok(es[k] !== en[k] && pt[k] !== en[k], k);
  assert.equal(cardText("xx", "Lisbon", "", "u").title, "12 places to try in Lisbon");
  assert.ok(fs.readFileSync(__dirname + "/../for-hosts.html", "utf8").includes('id="hc-lang"'));
});

test("a card link fills the form: known cities only, name capped, thank-you page keeps the pair (Bf635d3)", () => {
  const cities = Object.keys(JSON.parse(fs.readFileSync(__dirname + "/../data/host-card-places.json", "utf8")).cities);
  assert.deepEqual(fromQuery("?city=sao+paulo&name=Casa%20Azul", cities), { city: "São Paulo", other: "", name: "Casa Azul", lang: "" });
  assert.deepEqual(fromQuery("?city=Malm%C3%B6&name=Casa", cities), { city: "", other: "Malmö", name: "Casa", lang: "" });
  assert.equal(fromQuery("?city=Lisboa", cities).city, "Lisbon");
  for (const q of ["", "?city=Atlantis", "?city=%3Cimg%3E", "?city=__proto__", "?name=x"]) assert.equal(fromQuery(q, cities).city, "", q);
  assert.equal(fromQuery("?name=" + "a".repeat(200), cities).name.length, 40);
  const js = fs.readFileSync(__dirname + "/../for-hosts.js", "utf8");
  assert.equal(js.match(/innerHTML/g).length, 1); // only the QR svg, built from the slug-only link

  // the thank-you page script, run with a stored pair and with none
  const script = fs.readFileSync(__dirname + "/../thanks-add-place.html", "utf8").match(/<script>([\s\S]*?)<\/script>/)[1];
  const run = (stored) => {
    const a = { href: "/for-hosts.html" };
    new Function("sessionStorage", "document", script)({ getItem: () => stored }, { getElementById: () => a });
    return a.href;
  };
  assert.equal(run(null), "/for-hosts.html");
  assert.equal(run("not json"), "/for-hosts.html");
  const href = run(JSON.stringify({ city: "São Paulo", name: 'A&B "x"' }));
  assert.deepEqual(fromQuery(href.slice(href.indexOf("?")), cities), { city: "São Paulo", other: "", name: 'A&B "x"', lang: "" });
});

test("partner pages with a website offer the city card, and the snippet names the buyer type (Be832a4)", () => {
  const page = fs.readFileSync(__dirname + "/../embed/index.html", "utf8"), script = page.match(/<script>([\s\S]*?)<\/script>/)[1];
  const snippet = (search) => {
    const box = { value: page.match(/<textarea id="embed-code"[^>]*>([\s\S]*?)<\/textarea>/)[1] };
    new Function("document", "location", "fetch", script)({ getElementById: () => box }, { search }, () => new Promise(() => {}));
    return box.value;
  };
  for (const [file, src] of [["for-hosts", "host"], ["for-hostels", "hostel"], ["for-colivings", "coliving"], ["for-guides", "guide"]]) {
    assert.ok(fs.readFileSync(__dirname + "/../" + file + ".html", "utf8").includes('<a href="/embed/?src=' + src + '">Add five places for your city</a>'), file);
    assert.ok(snippet("?src=" + src).includes("/embed/city.html?city=lisbon&src=" + src), src);
  }
  for (const q of ["", "?src=%22%3E", "?src=" + "a".repeat(25)]) assert.ok(!snippet(q).includes("src=a") && snippet(q) === snippet(""), q);
});

test("every city card has 12 distinct places", () => {
  const d = JSON.parse(fs.readFileSync(__dirname + "/../data/host-card-places.json", "utf8"));
  assert.ok(Object.keys(d.cities).length >= 5);
  for (const [c, p] of Object.entries(d.cities)) {
    assert.equal(p.length, 12, c);
    assert.equal(new Set(p).size, 12, c);
    assert.ok(p.every((n) => typeof n === "string" && n.length > 1 && n.length < 90), c);
  }
});

test("no city card names a known chain (B521494)", () => {
  const d = JSON.parse(fs.readFileSync(__dirname + "/../data/host-card-places.json", "utf8"));
  const chain = /casa de to[nñ]o|sushi roll|mr\.? sushi|califa|sanborns|\bvips\b|\bra sushi|luke.s lobster|cafe grumpy|ramen danbo/i;
  assert.deepEqual(Object.values(d.cities).flat().filter((n) => chain.test(n)), []);
});

test("the guest message carries the card's exact link; a refused clipboard shows it for copying (B1895e2)", async () => {
  const els = {}, mk = () => ({ options: [{}], value: "", textContent: "", hidden: true, on: {}, classList: { toggle() {} }, addEventListener(k, f) { this.on[k] = f; },
    appendChild() {}, dispatchEvent() {}, focus() {}, select() { this.selected = true; } });
  const document = { getElementById: (id) => els[id] || (els[id] = mk()), createElement: (tag) => { const e = mk(); if (tag === "h3") titles.push(e); return e; } };
  const titles = [], navigator = { clipboard: { writeText: () => Promise.reject(new Error("denied")) } };
  const window = { NSDest: { slug: destSlug } };
  const codes = [], qrcode = Object.assign(() => ({ addData(x) { codes.push(x); }, make() {}, createSvgTag: () => "" }), { stringToBytesFuncs: {} });
  new Function("document", "window", "navigator", "fetch", "location", "qrcode", fs.readFileSync(__dirname + "/../for-hosts.js", "utf8"))(
    document, window, navigator, () => Promise.resolve({ ok: true, json: () => ({ cities: {} }) }), { search: "" }, qrcode);
  await new Promise(setImmediate);
  Object.assign(document.getElementById("hc-other-city"), { value: "Lisboa" });
  Object.assign(document.getElementById("hc-name"), { value: "Casa & Azul #1" });
  document.getElementById("hc-lang").value = "es";
  Object.assign(document.getElementById("hc-ssid"), { value: " Casa " });
  Object.assign(document.getElementById("hc-pass"), { value: "s3cret-pass" });
  els["hc-form"].on.submit({ preventDefault() {} });
  assert.equal(codes.length, 10); // the card and four slips, an app code and a Wi-Fi code on each
  assert.equal(titles[0].textContent, "Lugares para probar en Lisboa"); // no list for this town, so no number
  assert.ok(codes[1].includes(";S:Casa;P:s3cret-pass;") && !JSON.stringify([els["hc-msg"].value, els["hc-guide"].value, els["hc-wa"].href, els["hc-link"].textContent, codes[0]]).includes("s3cret"));
  const link = hostLink("Lisboa", "Casa & Azul #1"), sent = new URL(els["hc-wa"].href);
  assert.equal(sent.origin + sent.pathname, "https://wa.me/");
  assert.equal(sent.searchParams.get("text"), els["hc-msg"].value);
  assert.ok(els["hc-msg"].value.startsWith("Casa & Azul #1 te da la bienvenida. Desliza") && els["hc-msg"].value.endsWith("\n" + link + "\nEn iPhone: toca “Elegir una ciudad” y elige Lisboa. ¿Ya hay un viaje abierto? Toca su nombre arriba y luego “Nuevo viaje” dos veces."));
  assert.equal(els["hc-link"].textContent, link);
  assert.equal(els["hc-msg"].hidden, true);
  els["hc-copy"].on.click();
  await new Promise(setImmediate);
  assert.ok(!els["hc-msg"].hidden && els["hc-msg"].selected);
});

test("guidebook text: an optional tip in the card's language, counted apart from the QR card", () => {
  const { guidebookText, cardText } = require("../for-hosts.js");
  for (const [lang, tip, ios] of [["en", "Optional tip: swipe", /^On iPhone: tap “Pick a city”, then Lisbon\. .*“New trip”, then “Start new trip”\.$/], ["es", "Un consejo opcional: desliza", /^En iPhone: .* elige Lisboa\. /], ["pt", "Uma dica opcional: deslize", /^No iPhone: .* escolha Lisboa\. /]]) {
    const s = guidebookText(cardText(lang, "Lisbon", "Casa Azul", "x"), hostLink("Lisbon", "Casa Azul"));
    assert.ok(s.startsWith(tip), s);
    const lines = s.split("\n");
    assert.equal(lines.length, 3);
    assert.equal(lines[1], "https://nomadswipe.com/go/app/guidebook/lisbon-casa-azul?d=lisbon");
    assert.match(lines[2], ios);
    assert.doesNotMatch(s, /undefined|\{|check.?in/i);
  }
});

test("Wi-Fi code: special characters are escaped, no password means an open network (B0f4be6)", () => {
  const { wifiCode } = require("../for-hosts.js");
  assert.equal(wifiCode("Casa Azul", "abc12345"), "WIFI:T:WPA;S:Casa Azul;P:abc12345;;");
  assert.equal(wifiCode('a;b,c:d"e\\f', "p;w"), 'WIFI:T:WPA;S:a\\;b\\,c\\:d\\"e\\\\f;P:p\\;w;;');
  assert.equal(wifiCode("Café", ""), "WIFI:T:nopass;S:Café;;");
});

test("the web app pages show a first screen beside #root, with a counted store link (B17a81c)", () => {
  for (const slug of ["travel-diary", "discover"]) {
    const page = fs.readFileSync(__dirname + "/../" + slug + ".html", "utf8"), root = page.indexOf('id="root"'), shell = page.indexOf('<main id="ns-shell">');
    assert.ok(root > 0 && shell > root && page.slice(root, shell).split("<div").length + 1 === page.slice(root, shell).split("</div>").length, slug + ": outside #root");
    assert.ok(page.includes('href="/go/app/shell/' + slug + '"') && page.includes("s.remove()"), slug);
  }
});

test("?lang= picks the card language, anything else is ignored (B2a69c7)", () => {
  assert.deepEqual(["pt", "es", "de", "toString", ""].map((l) => fromQuery("?city=Lisboa&lang=" + l, ["Lisbon"]).lang), ["pt", "es", "", "", ""]);
});

test("a city the link cannot open: card, message and guidebook text tell every phone to pick it (B8d54ea)", () => {
  const { guestMessage, guidebookText } = require("../for-hosts.js");
  for (const [lang, scan, app] of [["en", "then pick Canggu", "In the app: "], ["es", "elige Canggu", "En la app: "], ["pt", "escolha Canggu", "No app: "]]) {
    const t = cardText(lang, "Canggu", "Casa Azul", "x"), link = hostLink("Canggu", "Casa Azul");
    assert.ok(t.scan.endsWith(scan), t.scan);
    for (const s of [guestMessage(t, "Casa Azul", link), guidebookText(t, link)]) assert.ok(s.includes("\n" + app) && !/iPhone: /.test(s), s);
    assert.ok(/iPhone: /.test(cardText(lang, "Lisbon", "", "x").ios) && !cardText(lang, "Lisbon", "", "x").scan.endsWith("Lisbon in the app"));
  }
});

test("the 2-week reminder is a valid calendar file whose link reopens the card (Ba4fdbf)", () => {
  const { checkUrl, reminderIcs } = require("../for-hosts.js");
  const url = checkUrl("São Paulo", "Casa; Azul, 2", "pt"), ics = reminderIcs(url, new Date(2026, 11, 27, 23, 30));
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
  for (const l of ics.split("\r\n")) assert.ok(Buffer.byteLength(l) <= 75, l);
  assert.ok(ics.includes("DTSTART:20270110T100000")); // two weeks on, across the year end
  const flat = ics.replace(/\r\n /g, "");
  assert.ok(flat.includes("\r\nURL:" + url + "\r\n"));
  const q = fromQuery(new URL(url).search, ["São Paulo", "Lisbon"]);
  assert.deepEqual([q.city, q.name, q.lang, new URL(url).searchParams.get("check")], ["São Paulo", "Casa; Azul, 2", "pt", "1"]);
  assert.ok(!/ssid|pass/i.test(url));
  for (const typed of ["Lisboa", "Roma", "New York", "Canggu"]) { // the reminder must look up the link that was printed
    const r = fromQuery(new URL(checkUrl(typed, "Casa Azul", "en")).search, ["Lisbon", "Rome", "New York City"]);
    assert.equal(hostLink(r.city || r.other, r.name), hostLink(typed, "Casa Azul"), typed);
  }
});

test("the four partner tools: the picker says so once the list is there, and a city with no deck link gets a note (B88bd5c, B8d54ea)", () => {
  for (const [f, id] of [["for-hosts", "hc"], ["for-travel-agents", "ta"], ["for-guides", "ta"], ["for-colivings", "ta"]]) {
    const js = fs.readFileSync(__dirname + "/../" + f + ".js", "utf8"), h = fs.readFileSync(__dirname + "/../" + f + ".html", "utf8");
    assert.ok(js.includes('sel.options[0].textContent = "Choose a city"') && js.includes('$("' + id + '-city").options[0].textContent = "Cities did not load"'), f);
    assert.ok(js.includes('$("' + id + '-nocity").hidden = !!deck(city)') && h.includes('id="' + id + '-nocity" hidden'), f);
  }
});

test("the last card is remembered on all five partner pages, never the Wi-Fi name or password (B212f85)", () => {
  for (const p of ["for-hosts", "for-guides", "for-colivings", "for-travel-agents", "for-creators"]) assert.ok(fs.readFileSync(__dirname + "/../" + p + ".js", "utf8").includes('"ns_partner_' + p + '"'), p);
  const saved = /\bremember\((\{.*\})\);/.exec(fs.readFileSync(__dirname + "/../for-hosts.js", "utf8"))[1];
  assert.ok(saved.includes("wifi: !!wifi.ssid }") && !/wifi\.pass|hc-pass/.test(saved));
});
