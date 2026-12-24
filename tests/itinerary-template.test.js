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
      querySelector: () => el("sheet"),
      querySelectorAll: (s) => (s === ".sheet input" ? fields : s === "a[data-format]" ? links : []),
    },
    window: { confirm: () => true, print() {}, gtag: (...a) => sent.push(a[2].method) },
    navigator: { clipboard: { writeText: (t) => { copied.push(t); return Promise.resolve(); } } },
    localStorage: storage,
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
      document: { documentElement: { classList: { add() {} } }, getElementById: el, querySelector: () => el("sheet"),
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
