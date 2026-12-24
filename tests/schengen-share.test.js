// Run: node --test tests/schengen-share.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { drawCard, check } = require("../schengen-calculator.js");

// Recording stand-in for a canvas: no canvas package in this repo.
function fakeCanvas() {
  const texts = [], rects = [];
  const ctx = { measureText: (t) => ({ width: t.length * 100 }), fillText: (t) => texts.push(t), fillRect: (...a) => rects.push(a) };
  return { canvas: { getContext: () => ctx }, texts, rects };
}

test("share card is 1200x630 and draws the number, window range and URL", () => {
  const f = fakeCanvas();
  const out = drawCard(f.canvas, 42, "2026-12-11");
  assert.equal(out.width, 1200);
  assert.equal(out.height, 630);
  assert.ok(f.texts.includes("42"));
  assert.ok(f.texts.includes("days left"));
  assert.ok(f.texts.some((t) => t.includes("2026-06-15 to 2026-12-11")), f.texts.join("|")); // 180 days inclusive
  assert.ok(f.texts.includes("nomadswipe.com/schengen-calculator"));
  assert.deepEqual(f.rects[0], [0, 0, 1200, 630]);
});

test("singular label and zero; no trip dates are drawn", () => {
  const f = fakeCanvas();
  drawCard(f.canvas, 1, "2026-12-11");
  assert.ok(f.texts.includes("day left"));
  const r = check([{ entry: "2026-09-01", exit: "2026-11-30" }], "2026-12-11");
  const g = fakeCanvas();
  drawCard(g.canvas, r.remaining, "2026-12-11");
  assert.ok(g.texts.includes(String(r.remaining)));
  assert.ok(!g.texts.join("|").includes("2026-09-01"));
});

// The es, pt and embed pages have no copy-formula button; the script must still draw the first trip row there.
for (const page of ["schengen-calculator.html", "es/calculadora-schengen.html", "pt/calculadora-schengen.html", "embed/schengen.html"]) {
  test("calculator starts on " + page, () => {
    const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), root = path.join(__dirname, "..");
    const html = fs.readFileSync(path.join(root, page), "utf8"), els = {};
    const el = () => ({ value: "", innerHTML: "", rows: [], addEventListener() {}, appendChild(d) { this.rows.push(d); }, querySelector: () => el(), querySelectorAll: () => [] });
    const document = { createElement: el, addEventListener: (_, fn) => fn(), dispatchEvent() {},
      getElementById: (id) => (new RegExp('id="' + id + '"').test(html) ? (els[id] = els[id] || el()) : null) };
    vm.runInNewContext(fs.readFileSync(path.join(root, "schengen-calculator.js"), "utf8"), { document, window: { addEventListener() {} }, location: { search: "" }, console });
    assert.equal(els.trips.rows.length, 1);
    assert.match(els.result.innerHTML, /class="meta"/);
  });
}

// Spanish and Portuguese results carry the same take-away buttons, in the page's own words (the page's real inline scripts run).
const LANGS = {
  es: { share: "Compartir este resultado", link: "Copiar un enlace a mis viajes", csv: "Descargar CSV", csvHead: "Entrada,Salida,Días", copied: "Enlace copiado",
    remind: "Agregar recordatorios de salida a mi calendario (30, 7 y 1 días antes)", summary: "SUMMARY:Schengen: falta 1 día para tu salida prevista", shared: "queda 1 de 90 días", bad: "dañado", card: "días restantes" },
  pt: { share: "Compartilhar este resultado", link: "Copiar um link das minhas viagens", csv: "Baixar CSV", csvHead: "Entrada,Saída,Dias", copied: "Link copiado",
    remind: "Adicionar lembretes de saída ao meu calendário (30, 7 e 1 dias antes)", summary: "SUMMARY:Schengen: falta 1 dia para a sua saída prevista", shared: "resta 1 de 90 dias", bad: "danificado", card: "dias restantes" },
};
for (const [lang, L] of Object.entries(LANGS)) {
  test(lang + ": share, trip link, CSV and exit reminders work in the page's language", async () => {
    const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), root = path.join(__dirname, "..");
    const html = fs.readFileSync(path.join(root, lang, "calculadora-schengen.html"), "utf8");
    const order = ["window.NS_TRIPS=location.hash", "/static/consent.js", 'id="shared"', 'id="trips"', "window.SCHENGEN_I18N = {",
      'src="/static/share.js"', 'src="/schengen-ics.js"', 'src="/schengen-calculator.js"'].map((s) => html.indexOf(s));
    assert.ok(order.every((n, i) => n > (i ? order[i - 1] : -1)), "page order: " + order);

    const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    function open(search, hash) {
      const els = {}, on = {}, blobs = [], copied = [];
      const el = () => ({ value: "", innerHTML: "", textContent: "", rows: [], added: [], parts: {}, addEventListener() {}, click() {}, remove() {},
        appendChild(c) { this.rows.push(c); this.added.push(c); }, querySelector(s) { return this.parts[s] || (this.parts[s] = el()); },
        querySelectorAll() { return this.rows; } });
      const document = { createElement: el, body: el(), addEventListener: (type, fn) => { on[type] = fn; }, dispatchEvent: (e) => on[e.type](e),
        getElementById: (id) => (html.includes('id="' + id + '"') || (els.result && els.result.innerHTML.includes('id="' + id + '"')) ? (els[id] = els[id] || el()) : null) };
      const location = { search, hash, origin: "https://nomadswipe.com", pathname: "/" + lang + "/calculadora-schengen.html" };
      const ctx = { document, location, console, history: { replaceState() {} }, addEventListener() {}, setTimeout() {},
        navigator: { clipboard: { writeText: (t) => { copied.push(t); return Promise.resolve(); } } },
        Blob: class { constructor(parts) { blobs.push(parts.join("")); } }, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
        CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o.detail; } } };
      ctx.window = ctx; ctx.self = ctx.top = ctx;
      vm.createContext(ctx);
      vm.runInContext(html.match(/<script>(\/\* trip dates[\s\S]*?)<\/script>/)[1], ctx);
      vm.runInContext(html.match(/window\.SCHENGEN_I18N = \{[\s\S]*?\n\};/)[0], ctx);
      vm.runInContext(fs.readFileSync(path.join(root, "schengen-ics.js"), "utf8"), ctx);
      const ics = on["schengen:result"];
      vm.runInContext(fs.readFileSync(path.join(root, "schengen-calculator.js"), "utf8"), ctx);
      on["schengen:result"] = ics;
      on.DOMContentLoaded();
      return { els, blobs, copied, ctx };
    }

    const hash = "#trips=1_today_" + day(0) + "." + day(60);
    const p = open("", hash), out = p.els.result;
    for (const s of [L.share, L.link, L.csv]) assert.ok(out.innerHTML.includes(">" + s + "</button>"), s);
    assert.doesNotMatch(out.innerHTML, /Share this result|Copy a link|Download CSV|Save the copied link/);
    p.els["trips-link"].onclick.call(p.els["trips-link"]);
    await Promise.resolve();
    assert.deepEqual(p.copied, ["https://nomadswipe.com/" + lang + "/calculadora-schengen.html" + hash]);
    assert.equal(p.els["trips-link"].textContent, L.copied);
    p.els["trips-csv"].onclick();
    assert.ok(p.blobs[0].startsWith("\uFEFF" + L.csvHead + "\r\n" + day(0)), p.blobs[0]);
    const remind = out.added.at(-1);
    assert.equal(remind.textContent, L.remind);
    remind.onclick();
    const cal = p.blobs[1].replace(/\r\n /g, "");
    assert.ok(cal.includes(L.summary) && cal.includes("https://nomadswipe.com/" + lang + "/calculadora-schengen.html"), cal);
    assert.doesNotMatch(cal, /until your planned exit|Plan where to go next|Check your/);

    const f = fakeCanvas();
    drawCard(f.canvas, 30, "2026-12-11", p.ctx.SCHENGEN_I18N.card);
    assert.ok(f.texts.includes(L.card) && f.texts.includes("nomadswipe.com/" + lang + "/calculadora-schengen"), f.texts.join("|"));
    assert.doesNotMatch(f.texts.join("|"), /days|CALCULATOR/);

    assert.ok(open("?left=1", "").els.shared.textContent.includes(L.shared));
    assert.ok(open("", "#trips=2_today_x").els.shared.textContent.includes(L.bad));
  });
}
