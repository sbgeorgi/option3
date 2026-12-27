// Run: node --test tests/itinerary-template.test.js
// The sheet's real inline script on a stub DOM: fields survive a reload, Clear empties them, the copied text ends with the page link.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const zlib = require("node:zlib");

const html = fs.readFileSync(path.join(__dirname, "..", "itinerary-template.html"), "utf8");
const script = /<script>\s*(\(function \(\) \{\s*document\.documentElement[\s\S]*?)<\/script>/.exec(html)[1];

function open(storage) {
  const on = {}, made = {}, copied = [];
  const fields = [{ value: "" }, { value: "" }, { value: "" }];
  const sent = [], links = ["docx", "csv", "md"].map((f) => ({ getAttribute: () => f, addEventListener(e, fn) { on[f + ":" + e] = fn; } }));
  const el = (id) => made[id] || (made[id] = { value: "", addEventListener(e, f) { on[id + ":" + e] = f; } });
  vm.runInNewContext(script, {
    document: {
      documentElement: { classList: { add() {} } }, getElementById: el,
      querySelector: (q) => (q === ".sheet" ? el("sheet") : null),
      querySelectorAll: (s) => (s === ".sheet input" ? fields : s === "a[data-format]" ? links : []),
    },
    window: { confirm: () => true, print() {}, gtag: (...a) => sent.push(a[2].method) },
    navigator: { clipboard: { writeText: (t) => { copied.push(t); return Promise.resolve(); } } },
    localStorage: storage, setTimeout() {}, clearTimeout() {},
  });
  return { fields, on, copied, sent };
}

const memory = () => {
  const m = {};
  return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } };
};

test("typed fields are restored after a reload and Clear removes them", () => {
  const s = memory(), a = open(s);
  a.fields[1].value = "Lisbon <b>";
  a.on["sheet:input"]();
  const b = open(s);
  assert.equal(b.fields[1].value, "Lisbon <b>");
  b.on["clear-btn:click"]();
  assert.equal(b.fields[1].value, "");
  assert.deepEqual(s.m, {});
  assert.match(html, /id="clear-btn">Clear</);
});

test("storage that throws leaves the page working, and the copied plan ends with the page link", () => {
  const boom = () => { throw new Error("private mode"); };
  const p = open({ getItem: boom, setItem: boom, removeItem: boom });
  p.on["sheet:input"]();
  p.on["clear-btn:click"]();
  p.on["copy-btn:click"]();
  assert.ok(p.copied[0].endsWith("\nMade with https://nomadswipe.com/itinerary-template.html?utm_source=copy_sheet"));
});

test("the page and llms-full.txt never claim typed text is unsaved while the sheet stores it", () => {
  const llms = fs.readFileSync(path.join(__dirname, "..", "llms-full.txt"), "utf8");
  assert.match(html, /localStorage\.setItem\(KEY/);
  for (const t of [html, llms]) assert.doesNotMatch(t, /nothing you type is saved|reloading the page clears/i);
});

test("docx and csv carry the .md headings and tables, and each format sends one event", () => {
  const file = (ext) => fs.readFileSync(path.join(__dirname, "..", "itinerary-template." + ext));
  const md = file("md").toString().replace(/\r/g, "");
  const headings = [...md.matchAll(/^#+ (.+)$/gm)].map((m) => m[1]);
  const header = "Time,Place,Notes or address,Buffer after";

  const csv = file("csv").toString("utf8");
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const rows = csv.slice(1).trimEnd().split(/\r?\n/);
  assert.deepEqual([...new Set(rows.map((r) => r.replace(/"[^"]*"/g, "x").split(",").length))], [4]);
  assert.equal(rows.filter((r) => r === header).length, 3);
  for (const h of headings) assert.ok(rows.includes(h + ",,,"), h);

  const zip = file("docx");
  let xml = "";
  for (let i = zip.indexOf("PK\x01\x02"); i >= 0; i = zip.indexOf("PK\x01\x02", i + 4)) {
    if (zip.toString("utf8", i + 46, i + 46 + zip.readUInt16LE(i + 28)) !== "word/document.xml") continue;
    const at = zip.readUInt32LE(i + 42), start = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
    xml = zlib.inflateRawSync(zip.subarray(start, start + zip.readUInt32LE(i + 20))).toString();
  }
  const text = (x) => (x.match(/<w:t(?: [^>]*)?>[^<]*/g) || []).map((t) => t.replace(/.*>/, "")).join("");
  const paras = [...xml.matchAll(/<w:p>.*?<\/w:p>/gs)].map((m) => m[0]);
  assert.deepEqual(paras.filter((p) => /w:val="Heading\d"/.test(p)).map(text), headings);
  const tables = xml.match(/<w:tbl>.*?<\/w:tbl>/gs);
  assert.equal(tables.length, 3);
  for (const t of tables) {
    const trs = t.match(/<w:tr[ >].*?<\/w:tr>/gs);
    assert.equal(trs.length, 6);
    assert.equal(trs[0].match(/<w:tc>.*?<\/w:tc>/gs).map(text).join(","), header);
  }

  const p = open(memory());
  for (const f of ["docx", "csv", "md"]) p.on[f + ":click"]();
  assert.deepEqual(p.sent, ["docx", "csv", "md"]);
});

test("the map button passes city and stop names in the hash only, as text, capped", () => {
  const { textFromHash, hashParam } = require("../static/itinerary-map.js");
  const press = (city, stops) => {
    const on = {}, made = {}, location = {};
    const el = (id) => made[id] || (made[id] = { value: id === "city" ? city : "", addEventListener(e, f) { on[id + ":" + e] = f; } });
    const rows = stops.map((v) => ({ querySelectorAll: () => [{ value: "9:00" }, { value: v }] }));
    vm.runInNewContext(script, {
      document: { documentElement: { classList: { add() {} } }, getElementById: el, querySelector: (q) => (q === ".sheet" ? el("sheet") : null),
        querySelectorAll: (s) => (s === ".day tbody tr" ? rows : []) },
      window: {}, navigator: {}, localStorage: memory(), location, URLSearchParams,
    });
    on["map-btn:click"]();
    return { href: location.href, status: el("status").textContent };
  };
  const url = new URL(press("Lisbon & <b>", ["Belem <img src=x>", "", "A #1 cafe"]).href, "https://nomadswipe.com/");
  assert.equal(url.pathname, "/itinerary-to-map.html");
  assert.equal(url.search, "");
  assert.equal(textFromHash(url.hash), "Belem <img src=x>\nA #1 cafe");
  assert.equal(hashParam(url.hash, "city"), "Lisbon & <b>");
  const big = new URL(press("c".repeat(500), Array(200).fill("x".repeat(100))).href, "https://nomadswipe.com/");
  assert.equal(textFromHash(big.hash).length, 4000);
  assert.equal(hashParam(big.hash, "city").length, 80);
  const none = press("Lisbon", ["", ""]);
  assert.equal(none.href, undefined);
  assert.match(none.status, /at least one stop/);
});

test("the map page reads the places its head script moved into history.state", () => {
  const { openedHash, hashParam } = require("../static/itinerary-map.js");
  assert.equal(hashParam(openedHash({ hash: "" }, { state: { hash: "#text=Belem%20Tower" } }), "text"), "Belem Tower");
  assert.equal(openedHash({ hash: "" }, { state: null }), "");
  assert.match(fs.readFileSync(path.join(__dirname, "..", "static/itinerary-map.js"), "utf8"), /linkHash = openedHash\(location, /);
});

test("the map page moves the places out of the address before analytics loads", () => {
  const map = fs.readFileSync(path.join(__dirname, "..", "itinerary-to-map.html"), "utf8");
  const inline = /<script>(\/\* places from a link[\s\S]*?)<\/script>/.exec(map);
  assert.ok(inline && inline.index < map.indexOf("/static/consent.js"));
  const seen = [];
  vm.runInNewContext(inline[1], { location: { hash: "#text=%3Cb%3E", pathname: "/itinerary-to-map.html", search: "" }, history: { replaceState: (s, _, u) => seen.push(s.hash, u) } });
  assert.deepEqual(seen, ["#text=%3Cb%3E", "/itinerary-to-map.html"]);
});

// The sheet on a phone: head script and sheet script on a stub page with all 69 fields and the real QR library.
const qrcode = require("../static/vendor/qrcode-generator-2.0.4.js");
const head = /<script>\s*(\/\/ A shared sheet[\s\S]*?)<\/script>/.exec(html);
const BASE = "https://nomadswipe.com/itinerary-template.html#s=";

function page(storage = memory(), hash = "", screen) {
  const on = {}, made = {}, copied = [], timers = [];
  const node = () => ({ value: "", textContent: "", hidden: false, className: "", scrollIntoView() {},
    addEventListener(e, f) { this["on" + e] = f; } });
  const el = (id) => made[id] || (made[id] = node());
  const fields = Array.from({ length: 69 }, node);
  const img = Object.assign(node(), { src: "/static/ns/qr/itinerary-template.svg", alt: "store" }), mail = node();
  const say = Object.assign(node(), { textContent: "Scan with your phone" });
  const desk = Object.assign(node(), { querySelector: (q) => ({ img, span: say, a: mail })[q], appendChild: (n) => (made.copy = n) });
  const location = { hash, pathname: "/itinerary-template.html", search: "" };
  const box = {
    location, history: { replaceState() { location.hash = ""; } },
    window: { qrcode, confirm: () => true, addEventListener: (e, f) => { on[e] = f; } },
    document: {
      documentElement: { classList: { add() {} } }, getElementById: el, createElement: node,
      querySelector: (q) => (q === ".sheet" ? el("sheet") : desk),
      querySelectorAll: (q) => (q === ".sheet input" ? fields : []),
    },
    navigator: { clipboard: { writeText: (t) => { copied.push(t); return Promise.resolve(); } } },
    localStorage: storage, setTimeout: (f) => timers.push(f), clearTimeout() { timers.length = 0; },
  };
  if (screen) box.matchMedia = box.window.matchMedia = () => screen;
  vm.createContext(box);
  vm.runInContext(head[1], box);
  const cleared = location.hash;
  vm.runInContext(script, box);
  return {
    fields, img, say, mail, desk, location, on, el, cleared, storage, made,
    values: () => fields.map((f) => f.value),
    type(i, v) { fields[i].value = v; el("sheet").oninput(); },
    wait() { timers.splice(0).forEach((f) => f()); },
    link() { made.copy.onclick(); return copied[copied.length - 1]; },
  };
}

const TRIP = { 0: "Lisboa & S\u00e3o Paulo \ud83c\udf0d", 1: "\u00c9vora", 3: "3 Aug", 5: "9:30", 6: "Caf\u00e9 ~ A Brasileira",
  7: "Rua Garrett 120, 100% #1 + tea 'ok'?", 8: "20 min", 68: "\ud83d\udc68\u200d\ud83d\udc69\u200d\ud83d\udc67 end" };
function typed(p, data = TRIP) {
  for (const [i, v] of Object.entries(data)) p.type(+i, v);
  p.wait();
  return p;
}

test("the page has the 69 sheet fields the stub uses", () => {
  const sheet = /<article class="sheet"[\s\S]*?<\/article>/.exec(html)[0];
  assert.equal(sheet.match(/<input /g).length, 69);
});

test("a filled sheet becomes a QR and link that fill another browser, accents, emoji, times and notes intact", () => {
  const a = typed(page());
  assert.match(a.img.src, /^data:image\/gif;base64,/);
  assert.equal(a.img.alt, "QR code that opens your filled sheet on your phone");
  assert.equal(a.desk.className, "ns-desk ns-sheetqr");
  assert.equal(a.mail.hidden, true);
  assert.equal(a.made.copy.hidden, false);
  const link = a.link();
  assert.ok(link.startsWith(BASE));
  assert.match(link, /^[\x21-\x7e]+$/);
  const qr = qrcode(0, "L");
  qr.addData(link); qr.make();
  assert.equal(a.img.src, qr.createDataURL(4, 16), "the QR holds the same link the button copies");

  const b = page(memory(), new URL(link).hash);
  assert.equal(b.cleared, "", "hash is off the address before any later script runs");
  assert.deepEqual(b.values(), a.values());
  assert.deepEqual(JSON.parse(b.storage.m.ns_itinerary), a.values());
  assert.equal(b.el("shared-ask").hidden, true);
});

test("the store QR stays until something is typed, and comes back after Clear", () => {
  const p = page();
  const isStore = () => {
    assert.equal(p.img.src, "/static/ns/qr/itinerary-template.svg");
    assert.equal(p.img.alt, "store");
    assert.equal(p.say.textContent, "Scan with your phone");
    assert.equal(p.desk.className, "ns-desk");
    assert.deepEqual([p.img.hidden, p.mail.hidden, p.made.copy.hidden], [false, false, true]);
  };
  isStore();
  typed(p, { 6: "Belem" });
  assert.match(p.img.src, /^data:/);
  p.el("clear-btn").onclick();
  isStore();
});

test("over 900 characters of link there is no QR, only Copy link, and the link still restores", () => {
  const a = typed(page(), { 7: "x".repeat(900 - BASE.length - 7) });
  assert.equal(a.link().length, 900);
  assert.match(a.img.src, /^data:/);
  typed(a, { 7: a.fields[7].value + "x" });
  assert.deepEqual([a.img.hidden, a.made.copy.hidden, a.mail.hidden], [true, false, true]);
  assert.doesNotMatch(a.img.src, /^data:/);
  assert.match(a.say.textContent, /Too long for a QR code/);
  assert.deepEqual(page(memory(), new URL(a.link()).hash).values(), a.values());
});

test("a narrow screen draws no QR and offers no Copy link until the window is widened", () => {
  const screen = { matches: false, addEventListener(e, f) { this[e] = f; } };
  const p = typed(page(memory(), "", screen), { 6: "Belem" });
  assert.doesNotMatch(p.img.src, /^data:/);
  assert.equal(p.made.copy.hidden, true);
  screen.matches = true;
  screen.change();
  assert.match(p.img.src, /^data:/);
  assert.equal(p.made.copy.hidden, false);
});

test("a malformed, oversized or padded hash is ignored without an error, and text is only ever a value", () => {
  for (const hash of ["#s=", "#s=%E0%A4%A", "#s=~~~", "#s=+++", "#s=" + "a".repeat(20001), "#sheet-title"]) {
    const p = page(memory(), hash);
    assert.ok(p.values().every((v) => v === ""), hash.slice(0, 20));
    assert.deepEqual(p.storage.m, {});
  }
  const p = page(memory(), "#s=%3Cimg+src%3Dx+onerror%3Dalert(1)%3E~%E0%A4%A~ok" + "~".repeat(80) + "extra&fbclid=1");
  assert.deepEqual(p.values().slice(0, 3), ["<img src=x onerror=alert(1)>", "", "ok"]);
  assert.equal(p.values().length, 69);
});

test("a different saved sheet is never overwritten without a choice", () => {
  const link = new URL(typed(page(), { 0: "Shared trip" }).link()).hash;
  const mine = () => { const s = memory(); typed(page(s), { 0: "My trip" }); return s; };
  const s = mine(), before = s.m.ns_itinerary;
  const a = page(s, link);
  assert.equal(a.el("shared-ask").hidden, false);
  assert.equal(a.fields[0].value, "My trip");
  assert.equal(s.m.ns_itinerary, before);
  a.el("shared-keep").onclick();
  assert.equal(a.el("shared-ask").hidden, true);
  assert.equal(s.m.ns_itinerary, before);

  const b = page(mine(), link);
  b.el("shared-open").onclick();
  assert.equal(b.fields[0].value, "Shared trip");
  assert.equal(JSON.parse(b.storage.m.ns_itinerary)[0], "Shared trip");

  const same = memory();
  typed(page(same), { 0: "Shared trip" });
  assert.equal(page(same, link).el("shared-ask").hidden, true);

  // a sheet link pasted into the open page changes only the hash: same rule, and the address is cleared again
  const c = page(mine());
  c.location.hash = link;
  c.on.hashchange();
  assert.equal(c.location.hash, "");
  assert.equal(c.el("shared-ask").hidden, false);
  assert.equal(c.fields[0].value, "My trip");
});

test("the sheet hash is taken off the address before analytics can load", () => {
  assert.ok(head && head.index < html.indexOf('<script src="/static/consent.js">'));
  assert.doesNotMatch(html.slice(0, head.index), /consent\.js"|googletagmanager\.com/);
  assert.doesNotMatch(script, /gtag\([^)]*(hash|link|value)/);
});
