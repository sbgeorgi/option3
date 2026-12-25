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
