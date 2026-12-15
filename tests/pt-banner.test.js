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

function run(lang, pathname, store) {
  const body = el("body");
  const sandbox = {
    navigator: { language: lang }, location: { pathname, hostname: "nomadswipe.com" },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    document: {
      readyState: "complete", body, head: el("head"), documentElement: el("html"), cookie: "",
      createElement: el, addEventListener() {}, getElementById() { return null; },
    },
    console,
  };
  sandbox.window = sandbox;
  sandbox.addEventListener = () => {};
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return body;
}

const findBar = (body) => body.children.find((c) => c.attributes["aria-label"] === "Portuguese version");

test("pt-BR visitor on an English page gets the bar with the /pt/ link", () => {
  const bar = findBar(run("pt-BR", "/", {}));
  assert.ok(bar, "bar is shown");
  const [a, x] = bar.children;
  assert.equal(a.href, "/pt/get.html?from=banner");
  assert.equal(a.textContent, "Ver em português - baixar o app");
  assert.equal(x.tagName, "button");
  assert.equal(x.attributes["aria-label"], "Dismiss");
});

test("non-Portuguese visitor gets no bar", () => {
  assert.equal(findBar(run("en-US", "/", {})), undefined);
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
