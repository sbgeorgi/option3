// Just enough DOM to run a tool page's real script in node:vm (used by tool-result-link and tool-result-qr tests).
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

function dom({ url = "https://nomadswipe.com/tool.html", files, globals = {}, found = {}, setup }) {
  const made = {}, all = [], loaded = [];
  function node(tag) {
    const n = {
      tag, children: [], attrs: {}, dataset: {}, on: {}, options: [], value: "", textContent: "", className: "", hidden: false,
      addEventListener(e, f) { (this.on[e] = this.on[e] || []).push(f); },
      fire(e) { (this.on[e] || []).forEach((f) => f({ preventDefault() {} })); },
      add(o) { this.options.push(o); if (this.options.length === 1) this.value = o.value; },
      appendChild(c) { c.parent = this; this.children.push(c); return c; },
      append(...c) { c.forEach((x) => typeof x === "object" && this.appendChild(x)); },
      replaceChildren() { this.children = []; },
      remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; },
      after(c) { this.parent.appendChild(c); },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
      closest(s) { return s === "label" ? this.label || null : null; },
      querySelector(s) { return this.subs && this.subs[s] || null; },
      querySelectorAll() { return []; },
      set href(v) { this.attrs.href = v; }, get href() { return this.attrs.href; },
      set innerHTML(html) {
        this.children = [];
        this.html = html;
        for (const [, h] of html.matchAll(/href="([^"]+)"/g)) { const a = node("a"); a.attrs.href = h; a.html = html; this.appendChild(a); }
      },
      get innerHTML() { return this.html || ""; },
    };
    Object.defineProperty(n, "textContentAll", { get() { return this.textContent + this.children.map((c) => c.textContentAll).join(" "); } });
    all.push(n);
    return n;
  }
  const el = (id) => made[id] || (made[id] = node(id));
  const walk = (n) => [n, ...n.children.flatMap(walk)];
  const roots = () => Object.values(made);
  const links = () => [...new Set(roots().flatMap(walk))].filter((n) => n.tag === "a" && n.attrs.href);
  const loc = new URL(url);
  const history = { replaceState(_, __, to) { loc.href = new URL(to, loc.href).href; } };
  const document = {
    documentElement: {},
    getElementById: el, createElement: node, createTextNode: (t) => Object.assign(node("#text"), { textContent: t }),
    querySelectorAll: (s) => found[s] || (/\/go\//.test(s) ? links() : []), querySelector: () => null,
    addEventListener(e, f) { if (e === "DOMContentLoaded") loaded.push(f); },
  };
  const ctx = {
    document, location: loc, history, navigator: { userAgent: "node" }, URL, URLSearchParams, Intl, console, setTimeout,
    Option: function (text, value) { this.text = text; this.value = value; },
    fetch: () => Promise.reject(new Error("offline")), addEventListener(e, f) { el("window").addEventListener(e, f); },
    ...globals,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  if (setup) setup(el, node);
  for (const f of files) vm.runInContext(read(f), ctx);
  loaded.forEach((f) => f());
  const settle = () => new Promise((r) => setImmediate(() => setImmediate(r)));
  return { el, node, links, loc, ctx, settle };
}

module.exports = { dom, read };
