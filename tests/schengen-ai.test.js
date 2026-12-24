// Ask-AI row on the Schengen calculator (B8bbad5). Run: node tests/schengen-ai.test.js
"use strict";
const assert = require("assert"), S = require("../schengen-calculator.js");
const url = "https://nomadswipe.com/schengen-calculator.html";
const free = S.check([{ entry: "2026-01-01", exit: "2026-01-10" }], "2026-03-01");
let s = S.aiSentence(free, "2026-03-01", url);
assert.ok(s.includes("used 10 of 90") && s.includes("80 free") && s.includes("stay within") && s.includes(url) && !/2026-01-0/.test(s), s);
const full = S.check([{ entry: "2026-01-01", exit: "2026-03-31" }], "2026-04-01");
s = S.aiSentence(full, "2026-04-01", url);
assert.ok(/none free until 20/.test(s), s);
const row = S.aiRow(s);
assert.deepStrictEqual([...row.matchAll(/data-ai="(\w+)"/g)].map((m) => m[1]), ["chatgpt", "claude", "perplexity"]);
assert.ok(row.includes("</a>, <a") && row.includes(" or <a href=\"https://www.perplexity.ai/search?q=" + encodeURIComponent(s)), row);
assert.ok(row.includes("https://claude.ai/new?q=" + encodeURIComponent(s)));
console.log("schengen-ai: ok");

require("node:test")("es and pt pages give the Ask row and the prompt in their own language", () => {
  const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
  const { aiRow, aiSentence } = require("../schengen-calculator.js");
  for (const [page, row, prompt] of [["es", /^<p class="ns-ai">Pregunta a .* o a <a .*no tus fechas\.<\/p>$/, /^Mi resultado/], ["pt", /^<p class="ns-ai">Pergunte ao .* ou ao <a .*não as suas datas\.<\/p>$/, /^Meu resultado/]]) {
    const html = fs.readFileSync(path.join(__dirname, "..", page, "calculadora-schengen.html"), "utf8"), window = {};
    vm.runInNewContext(html.match(/window\.SCHENGEN_I18N = \{[\s\S]*?\n\};/)[0], { window });
    const ai = window.SCHENGEN_I18N.ai;
    const text = aiSentence({ used: 10, remaining: 80, violation: null }, "2026-12-24", "https://nomadswipe.com/x", ai);
    assert.match(text, prompt);
    assert.match(aiRow(text, ai), row);
  }
});

