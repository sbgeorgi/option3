// Run: node --test tests/tool-result-link.test.js
// Packing lists, tourist tax and how-many-days: one app link under the result for the picked city, ?d= only for deck cities.
const test = require("node:test");
const assert = require("node:assert/strict");
const { dom, read } = require("./tool-dom.js");

const result = (p, slug) => p.links().map((a) => a.attrs.href).filter((h) => h.startsWith("/go/app/result/" + slug));

for (const [js, html, slug, text] of [
  ["packing-list.js", "packing-list.html", "packing-list", "See what to do in Valencia in NomadSwipe"],
  ["packing-list-pt.js", "pt/lista-de-mala.html", "pt-lista-de-mala", "Veja o que fazer em Valência no NomadSwipe"],
]) {
  test(slug + ": link for the picked city only, ?d= only for a deck city", async () => {
    const load = async (search) => {
      const p = dom({ url: "https://nomadswipe.com/x.html" + search, files: ["static/ns/dest.js", js] });
      await p.settle();
      return p;
    };
    assert.deepEqual(result(await load(""), slug), [], "default city is not a pick");
    assert.deepEqual(result(await load("?city=tokyo"), slug), ["/go/app/result/" + slug + "?d=tokyo"]);
    const v = await load("?city=valencia");
    assert.deepEqual(result(v, slug), ["/go/app/result/" + slug]);
    assert.ok(v.el("result").innerHTML.includes(">" + text + "</a>"));
    const p = await load("");
    p.el("pk-city").value = "rome";
    p.el("pk-form").fire("submit");
    await p.settle();
    assert.deepEqual(result(p, slug), ["/go/app/result/" + slug + "?d=rome"]);
    const h = read(html);
    assert.ok(h.indexOf("ns/dest.js") > 0 && h.indexOf("ns/dest.js") < h.indexOf(js + '"'));
  });
}

test("tourist-tax: no link until a city is picked, then ?d= for it", () => {
  const load = (search) => dom({
    url: "https://nomadswipe.com/tourist-tax.html" + search, files: ["static/form-url.js", "static/ns/dest.js", "tourist-tax.js"],
    setup: (el) => {
      for (const id of ["city", "nights", "guests", "rooms", "price", "band", "period"]) el(id).label = { firstChild: {}, hidden: false };
      Object.assign(el("city"), { tagName: "SELECT", value: "amsterdam", options: [{ value: "amsterdam" }, { value: "rome" }] });
      for (const id of ["band", "period"]) el(id).tagName = "SELECT";
      Object.assign(el("nights"), { value: "2" }); el("guests").value = "2"; el("rooms").value = "1"; el("price").value = "100";
    },
  });
  const none = load("");
  assert.match(none.el("result").textContentAll, /Total tourist tax/);
  assert.deepEqual(result(none, "tourist-tax"), []);
  const p = load("?city=rome");
  p.el("band").value = "h3";
  p.el("nights").fire("input");
  assert.match(p.el("result").textContentAll, /See what to do in Rome in NomadSwipe/);
  assert.deepEqual(result(p, "tourist-tax"), ["/go/app/result/tourist-tax?d=rome"]);
  const h = read("tourist-tax.html");
  assert.ok(h.indexOf("ns/dest.js") > 0 && h.indexOf("ns/dest.js") < h.indexOf('tourist-tax.js"'));
});

test("how-many-days: the city jumped to gets the link, none without one", () => {
  const data = read("how-many-days.html").match(/id="hmd-data"[^>]*>([\s\S]*?)<\/script>/)[1];
  const load = (hash) => dom({
    url: "https://nomadswipe.com/how-many-days.html" + hash, files: ["static/ns/dest.js", "how-many-days.js"],
    setup: (el, node) => {
      el("hmd-data").textContent = data;
      for (const c of JSON.parse(data).cities) { const s = el("city-" + c.slug), ol = node("ol"); s.appendChild(ol); s.subs = { ".hmd-split": ol }; }
    },
  });
  assert.deepEqual(result(load(""), "how-many-days"), []);
  const p = load("#city-porto");
  assert.deepEqual(result(p, "how-many-days"), ["/go/app/result/how-many-days?d=porto"]);
  p.loc.hash = "#city-tucson";
  p.el("window").fire("hashchange");
  assert.deepEqual(result(p, "how-many-days"), ["/go/app/result/how-many-days?d=tucson"]);
  const h = read("how-many-days.html");
  assert.ok(h.indexOf("ns/dest.js") > 0 && h.indexOf("ns/dest.js") < h.indexOf('how-many-days.js"'));
});

// The default city is not a pick: not after a reload of the address the page wrote, and not on the phone that opens the QR.
for (const [name, files, html, slug] of [
  ["packing list", ["packing-list.js"], "packing", "packing-list"],
  ["pt packing list", ["packing-list-pt.js"], "packing", "pt-lista-de-mala"],
  ["tourist tax", ["static/form-url.js", "tourist-tax.js"], "tax", "tourist-tax"],
]) {
  test(name + ": load, reload and QR visit keep the default city unpicked, a real pick survives them", async () => {
    let qr;
    const load = async (url) => {
      const p = dom({
        url, files: ["static/ns/dest.js", ...files], globals: { NSResultQR: (u) => { if (u) qr = u; } },
        setup: html === "tax" ? (el) => {
          for (const id of ["city", "nights", "guests", "rooms", "price", "band", "period"]) el(id).label = { firstChild: {}, hidden: false };
          Object.assign(el("city"), { tagName: "SELECT", value: "amsterdam", options: [{ value: "amsterdam" }, { value: "rome" }] });
          Object.assign(el("nights"), { tagName: "INPUT", type: "number", value: "2", min: "", max: "", step: "" });
          el("guests").value = "2"; el("rooms").value = "1"; el("price").value = "100";
          for (const id of ["band", "period"]) el(id).tagName = "SELECT";
          el("band").value = "h3"; // the stub does not pick the first rebuilt option
          for (const id of ["guests", "rooms", "price"]) Object.assign(el(id), { tagName: "INPUT", type: "number" });
        } : undefined,
      });
      await p.settle();
      return p;
    };
    const first = await load("https://nomadswipe.com/t.html");
    if (html === "tax") first.el("nights").fire("change"); // any change writes the address
    assert.deepEqual(result(first, slug), []);
    for (const url of [first.loc.href, qr]) {
      assert.doesNotMatch(url, /city=/);
      assert.deepEqual(result(await load(url), slug), [], url);
    }
    const city = html === "tax" ? "city" : "pk-city", p = await load("https://nomadswipe.com/t.html");
    p.el(city).value = "rome";
    if (html === "tax") p.el(city).fire("change");
    else p.el("pk-form").fire("submit");
    await p.settle();
    for (const url of [p.loc.href, qr]) {
      assert.match(url, /city=rome/);
      assert.equal(result(await load(url), slug).length, 1, url);
    }
  });
}
