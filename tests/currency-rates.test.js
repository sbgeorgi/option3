// B2c3b16: the converter covers ARS, VND, COP and GEL, shows the source's attribution link and survives a failed rates request.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");
const src = fs.readFileSync(path.join(__dirname, "..", "currency.js"), "utf8");
const settle = () => new Promise((r) => setTimeout(r, 0));

async function open(search, fetch, stored) {
  const made = {}, urls = [];
  const el = (id) => made[id] || (made[id] = {
    value: "", innerHTML: "", options: [],
    add(o) { this.options.push(o); }, addEventListener() {},
  });
  vm.runInNewContext(src, {
    document: { getElementById: el }, window: {}, console, Intl, URLSearchParams,
    Option: function (text, value) { return { text, value }; },
    location: { search, href: "" }, history: { replaceState() {} },
    localStorage: { getItem: () => stored || null, setItem() {} },
    fetch: (u) => { urls.push(u); return fetch(); },
  });
  for (let i = 0; i < 5; i++) await settle();
  return { out: el("result").innerHTML, el, urls };
}
const ok = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ result: "success", time_last_update_unix: 1798070400, rates: { USD: 1, ARS: 1500, VND: 26000, COP: 3800, GEL: 2.7, EUR: 0.9 } }) });

test("USD converts to ARS, VND, COP and GEL with the attribution link", async () => {
  for (const [code, shown] of [["ARS", "150,000"], ["VND", "2,600,000"], ["COP", "380,000"], ["GEL", "270"]]) {
    const p = await open("?a=100&f=USD&t=" + code, ok);
    assert.deepEqual(p.urls, ["https://open.er-api.com/v6/latest/USD"]);
    assert.ok(p.out.includes(shown), code + " " + p.out);
    assert.ok(p.out.includes('href="https://www.exchangerate-api.com"') && p.out.includes("Rates By Exchange Rate API"));
    assert.equal(p.out.includes("official peso rate"), code === "ARS");
  }
});

test("Buenos Aires picks the peso", async () => {
  const p = await open("?c=Buenos+Aires", ok);
  assert.equal(p.el("cx-to").value, "ARS");
});

test("a failed or refused request keeps the last rates, else says so", async () => {
  const down = () => Promise.reject(new Error("offline"));
  const refused = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ result: "error" }) });
  const old = JSON.stringify({ at: 0, date: "2026-12-01", rates: { USD: 1, ARS: 1000 } });
  for (const fail of [down, refused]) {
    assert.match((await open("?a=1&f=USD&t=ARS", fail, old)).out, /2026-12-01/);
    assert.match((await open("", fail)).out, /could not be loaded/);
  }
});

test("a typed amount reads with a comma or a point; a negative or empty one says so", async () => {
  for (const file of ["currency.js", "es/convertidor-de-moneda.js"]) {
    const body = fs.readFileSync(path.join(__dirname, "..", file), "utf8").replace(/\r/g, "").match(/  function num\(s, cur\) \{[\s\S]*?\n  \}\n/)[0];
    const num = vm.runInNewContext("(" + body.trim() + ")");
    for (const [typed, want] of [["1500,50", 1500.5], ["1.500,50", 1500.5], ["1,500.50", 1500.5], ["1,500", 1500], ["1.500", 1500], ["1,50,000", 150000], ["1.234.567", 1234567], ["0.125", 0.125], ["1500,", 1500], ["$ 1 500", 1500], ["12345.678", 12345.678], ["Rs. 500", 500], ["S/. 1.500,50", 1500.5], ["1e3", null], ["\u221250", null], ["-50", null], ["", null], ["abc", null]])
      assert.equal(num(typed), want, file + " " + typed);
  }
  const omr = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ result: "success", time_last_update_unix: 1798070400, rates: { USD: 1, EUR: 0.9, OMR: 0.385 } }) });
  const o = await open("?a=1&f=OMR&t=USD", omr);
  o.el("cx-amt").value = "2.500"; o.el("cx-amt").oninput();
  assert.ok(o.el("result").innerHTML.includes("$6.49"), "three-decimal currency: " + o.el("result").innerHTML);
  assert.ok((await open("?a=2.125&f=USD&t=EUR", omr)).out.includes("€1.91"), "a link's point is a decimal");
  const p = await open("?a=100&f=USD&t=EUR", ok);
  p.el("cx-amt").value = "-50"; p.el("cx-amt").oninput();
  assert.ok(p.el("result").innerHTML.includes("Enter an amount"));
});
