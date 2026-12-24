// Dates of stays never reach Google Analytics: it reads link hrefs, the page address, its history changes and the site-search ?s= by itself.
// Run: node --test tests/stay-dates.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { dom, read } = require("./tool-dom.js");

const O = "https://nomadswipe.com";
const STAYS = "2026-01-06_2026-03-28";

test("a result holding stay dates is opened by the click, never written into an href", () => {
  const link = (attrs) => ({ attrs, getAttribute: (k) => attrs[k] ?? null, setAttribute: (k, v) => { attrs[k] = v; } });
  const MAIL = "mailto:?body=" + encodeURIComponent(O + "/go/app/qr/day-count");
  const WA = "https://wa.me/?text=" + encodeURIComponent(O + "/go/app/qr/day-count");
  const links = [link({ href: "#", "data-copy": O + "/go/app/copy/day-count" }), link({ href: MAIL, "data-handoff": "email" }), link({ href: WA, target: "_blank", "data-handoff": "whatsapp" })];
  const [copy, mail, wa] = links, img = link({ src: "x", alt: "x" });
  const desk = { querySelector: (s) => (s === "img" ? img : { textContent: "" }), querySelectorAll: () => links };
  const opened = [];
  const window = { matchMedia: () => ({ matches: true }), qrcode: () => ({ addData() {}, make() {}, getModuleCount: () => 21, createDataURL: () => "data:image/gif;base64,x" }),
    location: { href: O + "/day-count.html" }, open: (...a) => opened.push(a) };
  const document = { documentElement: { lang: "en" }, getElementById: () => ({ compareDocumentPosition: () => 4 }), querySelectorAll: () => [desk] };
  vm.runInContext(read("static/ns/result-qr.js"), vm.createContext({ window, document, URL }));
  const click = (a) => { let stopped = false; a.onclick({ preventDefault: () => { stopped = true; } }); assert.ok(stopped); };

  for (const url of [`${O}/day-count.html?s=${STAYS}`, `${O}/schengen-calculator.html#trips=1_today_2027-01-01.2027-01-02`]) {
    window.location.href = O + "/day-count.html";
    opened.length = 0;
    window.NSResultQR(url, true);
    assert.equal(mail.attrs.href, MAIL);
    assert.equal(wa.attrs.href, WA);
    assert.match(copy.attrs["data-copy"], /\?to=/, "copy is not an href: it keeps the result");
    click(wa);
    click(mail);
    const to = url.includes("#") ? "%23trips" : STAYS;
    assert.ok(opened[0][0].startsWith(WA) && decodeURIComponent(opened[0][0]).includes(decodeURIComponent(to)), opened[0][0]);
    assert.deepEqual(opened[0].slice(1), ["_blank", "noopener"]);
    assert.ok(window.location.href.startsWith(MAIL) && window.location.href !== MAIL, window.location.href);
  }
  window.NSResultQR(null, true);
  assert.equal(wa.onclick, null);
  window.NSResultQR(O + "/layover.html?hours=9");
  assert.match(wa.attrs.href, /hours/, "a result without stay dates stays a normal link");
  assert.equal(wa.onclick, null);
  assert.match(read("schengen-calculator.js"), /NSResultQR\(url, true\)/);
});

// The inline script day-count.html runs before consent.js.
function arrive(url) {
  const h = read("day-count.html");
  const inline = /<script>(\/\* stay dates[\s\S]*?)<\/script>/.exec(h);
  assert.ok(inline && inline.index < h.indexOf('src="/static/consent.js"'), "the address is cleaned before analytics loads");
  const location = new URL(url), history = { state: null, replaceState(s, _, to) { this.state = s; location.href = new URL(to, location.href).href; } };
  vm.runInNewContext(inline[1], { location, history, URLSearchParams });
  return { location, state: history.state };
}

// Runs day-count.js on a page at `url`, with `store` as this browser's localStorage.
function counter(store, qr = []) {
  return (url, st = null) => {
    const p = dom({
      url, files: [],
      globals: { NSResultQR: (u, dated) => qr.push([u, dated]), localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } } },
    });
    const make = p.ctx.document.createElement;
    p.ctx.document.createElement = (tag) => {
      const n = make(tag);
      if (tag === "li") n.subs = { ".dc-a": make("input"), ".dc-b": make("input"), ".dc-x": make("button") };
      return n;
    };
    const history = p.ctx.history;
    history.state = st;
    const replace = history.replaceState;
    history.replaceState = (s, t, to) => { history.state = s; replace(s, t, to); };
    vm.runInContext(read("day-count.js"), p.ctx);
    return p;
  };
}

test("day-count keeps the stays out of the address and still shares, emails and restores them", () => {
  const { location, state } = arrive(`${O}/day-count.html?s=${STAYS}&w=rolling&y=2026&utm_source=share_sheet`);
  assert.equal(location.href, `${O}/day-count.html?w=rolling&y=2026&utm_source=share_sheet`);

  const store = {}, qr = [], run = counter(store, qr);

  const p = run(location.href, state);
  assert.doesNotMatch(p.loc.href, /2026-0|[?&]s=/);
  assert.equal(p.ctx.history.state.s, STAYS, "a reload keeps the stays");
  const [result, dated] = qr[qr.length - 1];
  assert.equal(result, `${O}/day-count.html?s=${STAYS}&w=rolling&y=2026`);
  assert.equal(dated, true);
  assert.equal(/data-share-url="([^"]+)"/.exec(p.el("result").innerHTML)[1].replace(/&amp;/g, "&"), result);

  assert.deepEqual(store, {}, "opening a shared link does not overwrite the visitor's own stays");
  p.el("dc-form").fire("submit");
  const back = run(`${O}/day-count.html`, null);
  assert.equal(back.ctx.history.state.s, STAYS, "a later visit gets the counted stays back");
});

const OWN = "2025-01-01_2025-01-10";
const rowsOf = (p) => p.el("dc-rows").children.map((li) => li.subs[".dc-a"].value + "_" + li.subs[".dc-b"].value);
// Types one stay and the form's settings, then presses "Count my days".
function countStay(p, country, stay, { year, mode } = {}) {
  const [a, b] = stay.split("_"), li = p.el("dc-rows").children[0];
  p.el("dc-rows").children = [li];
  li.subs[".dc-a"].value = a;
  li.subs[".dc-b"].value = b;
  p.el("dc-country").value = country;
  if (year) p.el("dc-year").value = String(year);
  if (mode) p.el("dc-mode").value = mode;
  p.el("dc-form").fire("submit");
}

test("day-count never shows one country's stays, or example ones, under another country's address", () => {
  const run = counter({});
  countStay(run(`${O}/day-count.html`), "Spain", OWN, { year: 2025 });
  for (const visit of [run, counter({})]) {
    const p = visit(`${O}/day-count.html?w=year&y=2025&c=Portugal`);
    assert.match(p.el("result").innerHTML, /No stays in Portugal are saved/);
    assert.doesNotMatch(p.el("result").innerHTML, /of 183/);
    assert.deepEqual(rowsOf(p), ["_"]);
  }
  assert.match(run(`${O}/day-count.html?w=year&y=2025`).el("result").innerHTML, /No stays are saved/, "no country is not Spain either");
  countStay(run(`${O}/day-count.html?w=year&y=2025&c=Portugal`), "Portugal", "2025-02-01_2025-02-05");
  assert.match(run(`${O}/day-count.html?w=year&y=2025&c=spain`).el("result").innerHTML, /<strong>10<\/strong> of 183 days in spain/);
  assert.match(run(`${O}/day-count.html?w=year&y=2025&c=Portugal`).el("result").innerHTML, /<strong>5<\/strong> of 183 days in Portugal/);
});

test("day-count brings back the country, year and mode with the stays", () => {
  const run = counter({}), last = new Date().getUTCFullYear() - 1;
  countStay(run(`${O}/day-count.html`), "Spain", OWN, { year: last });
  let p = run(`${O}/day-count.html`);
  assert.deepEqual([p.el("dc-country").value, p.el("dc-year").value, p.el("dc-mode").value], ["Spain", String(last), "year"]);
  countStay(p, "Spain", OWN, { year: last + 1 });
  p.el("dc-mode").value = "rolling";
  p.el("dc-mode").onchange();
  p = run(`${O}/day-count.html`);
  assert.deepEqual([p.el("dc-year").value, p.el("dc-mode").value], [String(last + 1), "rolling"]);
});

test("counting a shared link does not replace the visitor's saved stays unless asked", () => {
  const store = {}, run = counter(store);
  countStay(run(`${O}/day-count.html`), "", OWN);
  const before = store.ns_stays;
  const p = run(`${O}/day-count.html?w=year&y=2026`, { s: STAYS });
  p.el("dc-form").fire("submit");
  assert.equal(store.ns_stays, before);
  const reload = run(p.loc.href, p.ctx.history.state);
  reload.el("dc-form").fire("submit");
  assert.equal(store.ns_stays, before, "nor after a reload");
  assert.match(reload.el("result").innerHTML, /id="dc-keep"/);
  reload.el("dc-keep").onclick.call(reload.el("dc-keep"));
  assert.equal(run(`${O}/day-count.html`).ctx.history.state.s, STAYS);
});

test("analytics gets day-count's address without its query, whatever the address says at load", () => {
  const config = (href) => {
    const el = () => ({ style: { setProperty() {}, removeProperty() {} }, classList: { add() {}, remove() {} }, setAttribute() {}, appendChild() {} });
    const document = { documentElement: el(), head: el(), body: el(), cookie: "", referrer: "", readyState: "complete", createElement: el, addEventListener() {},
      querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
    const window = { addEventListener() {} }, u = new URL(href);
    vm.runInNewContext(read("static/consent.js"), { window, document, location: u, localStorage: { getItem: () => "granted", setItem() {} }, navigator: { language: "en", userAgent: "" }, URL });
    return Array.from(window.dataLayer.find((a) => a[0] === "config")).pop().page_location;
  };
  assert.equal(config(`${O}/day-count.html`), `${O}/day-count.html`);
  assert.equal(config(`${O}/day-count?s=${STAYS}`), `${O}/day-count`);
  assert.equal(config(`${O}/layover.html?hours=9`), undefined);
});
