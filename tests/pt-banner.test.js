// Run: node --test tests/pt-banner.test.js
// Runs static/consent.js in a vm with a minimal DOM stub and checks the Portuguese bar rules.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const src = fs.readFileSync(path.join(__dirname, "..", "static", "consent.js"), "utf8");

function el(tag) {
  return {
    tagName: tag, children: [], attributes: {}, style: { cssText: "", setProperty() {}, removeProperty() {} },
    classList: { add() {}, remove() {}, contains() { return false; } },
    setAttribute(k, v) { this.attributes[k] = v; }, getAttribute(k) { return this.attributes[k]; },
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    insertBefore(c, ref) { this.children.unshift(c); c.parentNode = this; return c; },
    removeChild(c) { this.children.splice(this.children.indexOf(c), 1); c.parentNode = null; return c; },
    addEventListener() {}, focus() {}, offsetHeight: 0,
  };
}

function run(lang, pathname, store, alternates = [], pageLang = "en", search = "") {
  const body = el("body");
  const sandbox = {
    navigator: { language: lang }, location: { pathname, search, hostname: "nomadswipe.com" },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    document: {
      readyState: "complete", body, head: el("head"), documentElement: Object.assign(el("html"), { lang: pageLang }), cookie: "",
      createElement: el, addEventListener() {}, getElementById() { return null; },
      querySelectorAll: () => alternates.map(([hreflang, href]) => ({ getAttribute: (k) => (k === "hreflang" ? hreflang : href) })),
    },
    console,
  };
  sandbox.window = sandbox;
  sandbox.addEventListener = () => {};
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return body;
}

const findBar = (body, label = "Portuguese version") => body.children.find((c) => c.attributes["aria-label"] === label);

test("pt-BR visitor on an English page gets the bar with the /pt/ link", () => {
  const bar = findBar(run("pt-BR", "/", {}));
  assert.ok(bar, "bar is shown");
  const [a, x] = bar.children;
  assert.equal(a.href, "/pt/get.html?from=banner");
  assert.equal(a.textContent, "Ver em português - baixar o app");
  assert.equal(x.tagName, "button");
  assert.equal(x.attributes["aria-label"], "Dismiss");
});

test("an embedded trip map gets no bar: its link would not open inside the frame", () => {
  assert.equal(findBar(run("pt-BR", "/t/abc", {}, [], "en", "?embed=1")), undefined);
  assert.ok(findBar(run("pt-BR", "/t/abc", {}, [], "en", "?utm_source=x")));
});

test("non-Portuguese visitor gets no bar", () => {
  assert.equal(findBar(run("en-US", "/", {})), undefined);
});

test("a page already in the visitor's language gets no bar (confirmed.html translates itself)", () => {
  assert.equal(findBar(run("pt-BR", "/confirmed.html", {}, [], "pt-BR")), undefined);
  assert.ok(findBar(run("pt-BR", "/confirmed.html", {}, [], "en")));
});

test("pt visitor on a /pt/ page gets no bar", () => {
  assert.equal(findBar(run("pt-BR", "/pt/get.html", {})), undefined);
});

test("dismiss removes the bar and stays dismissed on the next visit", () => {
  const store = {};
  const body = run("pt-BR", "/", store);
  findBar(body).children[1].onclick();
  assert.equal(findBar(body), undefined);
  assert.equal(store.ns_pt_bar, "1");
  assert.equal(findBar(run("pt-BR", "/", store)), undefined);
});

const ALT = [
  ["x-default", "https://nomadswipe.com/schengen-calculator.html"],
  ["en", "https://nomadswipe.com/schengen-calculator.html"],
  ["pt-BR", "https://nomadswipe.com/pt/calculadora-schengen.html"],
  ["es-419", "https://nomadswipe.com/es/calculadora-schengen.html"],
];

test("pt bar links the page's pt twin as a same-site path", () => {
  const [a] = findBar(run("pt-BR", "/schengen-calculator.html", {}, ALT)).children;
  assert.equal(a.href, "/pt/calculadora-schengen.html");
});

test("es-MX visitor gets the Spanish bar with the es twin", () => {
  const body = run("es-MX", "/schengen-calculator.html", {}, ALT);
  const [a] = findBar(body, "Spanish version").children;
  assert.equal(a.href, "/es/calculadora-schengen.html");
  assert.equal(a.textContent, "Ver en español - descargar la app");
  assert.equal(findBar(body), undefined);
});

test("es visitor with no twin falls back to the /es/ hub; dismissal is separate from pt", () => {
  const store = {};
  const body = run("es", "/", store, [["en", "https://nomadswipe.com/"]]);
  const bar = findBar(body, "Spanish version");
  assert.equal(bar.children[0].href, "/es/get.html?from=banner");
  bar.children[1].onclick();
  assert.equal(store.ns_es_bar, "1");
  assert.equal(store.ns_pt_bar, undefined);
  assert.equal(findBar(run("es", "/", store), "Spanish version"), undefined);
});

test("es visitor on an /es/ page gets no bar; en visitor gets neither", () => {
  assert.equal(findBar(run("es-ES", "/es/get.html", {}, ALT), "Spanish version"), undefined);
  const body = run("en-US", "/", {}, ALT);
  assert.equal(findBar(body), undefined);
  assert.equal(findBar(body, "Spanish version"), undefined);
});

test("the consent strip speaks the page's language, English when it has no copy", () => {
  const strip = (lang) => {
    const box = run("en-US", "/x.html", {}, [], lang).children.find((c) => c.className === "ns-consent");
    const [p, row] = box.children;
    return [p.children[2].textContent, p.children[2].href, ...row.children.map((b) => b.textContent)];
  };
  assert.deepEqual(strip("en"), ["Learn more", "/privacypolicy.html#cookies", "Reject", "Accept"]);
  assert.deepEqual(strip("pt-BR"), ["Saiba mais", "/pt/privacidade.html#cookies", "Rejeitar", "Aceitar"]);
  assert.deepEqual(strip("es-419"), ["Más información", "/privacypolicy.html#cookies", "Rechazar", "Aceptar"]);
  assert.deepEqual(strip("id"), ["Pelajari lebih lanjut", "/privacypolicy.html#cookies", "Tolak", "Terima"]);
  assert.deepEqual(strip("de"), strip("en"));
});
