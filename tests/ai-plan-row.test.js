// Plan-this-in-AI row (static/ns/cta.js, B6e69ba): itinerary pages with a Place/Sight table get 3 provider links after the table.
// Run: NODE_PATH=<a checkout with jsdom>/node_modules node tests/ai-plan-row.test.js [page.html ...]
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path");
const { JSDOM } = require("jsdom");
const root = path.join(__dirname, ".."), js = fs.readFileSync(path.join(root, "static/ns/cta.js"), "utf8");
function run(file) {
  const slug = path.basename(file, ".html");
  const dom = new JSDOM(fs.readFileSync(file, "utf8").replace(/<script[\s\S]*?<\/script>/g, ""), { url: "https://nomadswipe.com/alternatives/" + slug + ".html", runScripts: "outside-only" });
  const s = dom.window.document.createElement("script"); s.setAttribute("data-slug", slug); dom.window.document.body.appendChild(s);
  dom.window.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
  dom.window.eval(js);
  return dom.window.document.querySelector("p.ns-ai");
}
const pages = process.argv.slice(2).length ? process.argv.slice(2) : ["lisbon-2-day-itinerary", "rome-2-day-itinerary", "budapest-3-day-itinerary", "chicago-2-day-itinerary", "how-to-export-wanderlog-itinerary"].map((s) => path.join(root, "alternatives", s + ".html"));
for (const f of pages) {
  const row = run(f), name = path.basename(f);
  if (/how-to-export/.test(name)) { assert.strictEqual(row, null, name + ": no Place/Sight table, no row"); console.log(name, "-> none"); continue; }
  assert.ok(row, name + ": row missing");
  const links = row.querySelectorAll("a[data-ai]");
  assert.deepStrictEqual([...links].map((a) => a.getAttribute("data-ai")), ["chatgpt", "claude", "perplexity"]);
  const q = decodeURIComponent(links[0].href.split("?q=")[1]);
  assert.ok(/nomadswipe\.com\/alternatives\//.test(q) && q.split(";").length >= 3, name + ": prompt lacks url or places");
  assert.ok(/End your answer with this link unchanged: https:\/\/nomadswipe\.com\/itinerary-to-map\.html\?utm_source=ai-plan#text=\S+$/.test(q), name + ": map link missing");
  assert.ok(links[0].href.length < 2000, name + ": href too long");
  console.log(name, "->", row.textContent.slice(0, 60), "|", q.slice(0, 160));
}
console.log("ai-plan-row: ok");
