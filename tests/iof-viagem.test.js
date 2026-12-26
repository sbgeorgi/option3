// Run: node --test tests/iof-viagem.test.js
// pt-BR IOF travel calculator: math, input parsing, dated source, head tags, sitemap and internal links.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const html = read("pt/calculadora-iof-viagem.html");
const PAGE = "https://nomadswipe.com/pt/calculadora-iof-viagem.html";

// Run the inline calculator with no DOM (its wiring bails out when the form is missing).
const mod = { exports: {} };
vm.runInNewContext(html.match(/<script id="iof-calc">([\s\S]*?)<\/script>/)[1], { module: mod, document: { getElementById: () => null }, Intl });
const { parseBRL, iofCalc, IOF_BP } = mod.exports;

test("IOF is 3.5% on every method, in cents", () => {
  assert.equal(JSON.stringify(iofCalc(1000, "cartao")), '{"rate":3.5,"iof":35,"total":1035}');
  assert.equal(iofCalc(2000, "especie").iof, 70);
  assert.equal(iofCalc(0.01, "saque").iof, 0);
  assert.equal(iofCalc(33.33, "prepago").iof, 1.17);
  assert.equal(iofCalc(100, "nope"), null);
  assert.equal(iofCalc(0, "cartao"), null);
  assert.equal(Object.values(IOF_BP).join(), "350,350,350,350");
});

test("pt-BR amounts parse; junk is rejected", () => {
  assert.equal(parseBRL("1.234,56"), 1234.56);
  assert.equal(parseBRL("R$ 1.000"), 1000);
  assert.equal(parseBRL("1000,5"), 1000.5);
  assert.equal(parseBRL("12.5"), 12.5);
  for (const bad of ["", "abc", "-5", "0", "1,2,3x"]) assert.equal(parseBRL(bad), null, bad);
});

test("page cites the dated source for the rate and the table matches the code", () => {
  assert.ok(html.includes("lidas em 15 de dezembro de 2026"));
  assert.ok(html.includes("https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2007/decreto/d6306.htm"));
  assert.equal((html.match(/<td>3,5%<\/td>/g) || []).length, 4);
});

test("head: pt-BR, canonical, no twin hreflang, JSON-LD parses, FAQ matches visible text", () => {
  assert.match(html, /<html lang="pt-BR">/);
  assert.ok(html.includes(`<link rel="canonical" href="${PAGE}">`));
  assert.equal((html.match(/hreflang=/g) || []).length, 1);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const faq = ld["@graph"].find((n) => n["@type"] === "FAQPage").mainEntity;
  assert.ok(faq.length >= 5);
  for (const q of faq) assert.ok(html.includes(`<h3>${q.name}</h3>`) && html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  const title = html.match(/<title>(.*?) \| NomadSwipe<\/title>/)[1];
  assert.ok(title.length < 60, title);
});

test("Play CTA goes through /pt/get.html; sitemap and internal links list the page", () => {
  assert.ok(html.includes('href="/pt/get.html"'));
  assert.ok(read("sitemap.xml").includes(`<loc>${PAGE}</loc>`));
  assert.ok(read("pt/calculadora-esim.html").includes('href="/pt/calculadora-iof-viagem.html"'));
  assert.ok(read("llms.txt").includes(PAGE));
});

test("store link and share appear with a result, the share text names value and IOF", () => {
  const el = (extra) => Object.assign({ on: {}, attrs: {}, addEventListener(e, f) { this.on[e] = f; }, setAttribute(k, v) { this.attrs[k] = v; } }, extra);
  let qr;
  const made = { "iof-form": el({ valor: { value: "1.000,00" }, metodo: { value: "cartao" } }), result: el(), "iof-next": el({ hidden: true }), share: el() };
  require("node:vm").runInNewContext(/<script id="iof-calc">([\s\S]*?)<\/script>/.exec(html)[1], { document: { getElementById: (id) => made[id] }, Intl, URLSearchParams,
    location: { origin: "https://nomadswipe.com", pathname: "/pt/calculadora-iof-viagem.html", search: "" }, window: { NSResultQR: (u, d) => { qr = u; assert.equal(d, true, "the amount never goes into a link address"); } } });
  made["iof-form"].on.input();
  assert.equal(qr, "https://nomadswipe.com/pt/calculadora-iof-viagem.html?valor=1.000%2C00&metodo=cartao", "the desktop QR reopens this result");
  assert.equal(made["iof-next"].hidden, false);
  assert.equal(made.share.attrs["data-share-line"].replace(/\s/g, " "), "IOF de R$ 1.000,00: R$ 35,00");
  made["iof-form"].valor.value = "x";
  made["iof-form"].on.input();
  assert.equal(qr, null);
  assert.equal(made["iof-next"].hidden, true);
  assert.match(html, /id="iof-next" hidden>[\s\S]*id="share"[\s\S]*href="\/go\/app\/result\/pt-calculadora-iof-viagem"[^>]*>Salve os lugares da viagem no NomadSwipe</);
  assert.ok(html.indexOf("</main>") < html.indexOf('<section class="ns-close"'), "the closing block is full width, outside main");
  for (const s of ['src="/static/share.js"', 'data-slug="pt-calculadora-iof-viagem"', 'class="ns-close"', "/go/play/closing/", "/go/ios/closing/", "qr/pt-calculadora-iof-viagem.svg"]) assert.ok(html.includes(s), s);
});

test("a shared link brings back the value and method", () => {
  const made = { "iof-form": { valor: { value: "" }, metodo: { value: "cartao" }, addEventListener() {} }, result: {}, "iof-next": {}, share: { setAttribute() {} } };
  require("node:vm").runInNewContext(/<script id="iof-calc">([\s\S]*?)<\/script>/.exec(html)[1], { document: { getElementById: (id) => made[id] }, Intl, URLSearchParams, location: { search: "?valor=1000&utm_source=share_sheet" } });
  assert.match(made.result.innerHTML.replace(/\s/g, " "), /IOF: R\$ 35,00/);
});
