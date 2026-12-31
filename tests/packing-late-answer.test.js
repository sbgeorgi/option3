// Run: node --test tests/packing-late-answer.test.js
// B8818ab: the weather answer for the month asked first may arrive last; the page must keep the month asked for last.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs");
const { JSDOM } = require("jsdom");
const root = __dirname + "/../", sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [page, script, late] of [["packing-list.html", "packing-list.js", "ok"], ["pt/lista-de-mala.html", "packing-list-pt.js", "ok"], ["packing-list.html", "packing-list.js", "fail"]]) test(script + ": a late answer (" + late + ") does not redraw the list", async () => {
  const time = [], v = []; for (let m = 1; m <= 12; m++) for (let d = 1; d <= 9; d++) { time.push(new Date().getFullYear() - 1 + "-" + String(m).padStart(2, "0") + "-0" + d); v.push(m); }
  const w = new JSDOM(fs.readFileSync(root + page, "utf8"), { url: "https://nomadswipe.com/" + page, runScripts: "outside-only", pretendToBeVisual: true }).window, answers = [];
  w.fetch = () => new Promise((resolve, reject) => answers.push({ ok: () => resolve({ ok: true, json: async () => ({ daily: { time, temperature_2m_max: v, temperature_2m_min: v, precipitation_sum: v.map(() => 0) } }) }), fail: () => reject(new Error("late")) }));
  w.eval(fs.readFileSync(root + script, "utf8"));
  await sleep(20);
  const ask = (m) => { w.document.getElementById("pk-month").value = String(m); w.document.querySelector("form").dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true })); };
  ask(3); ask(8);
  const slow = answers[answers.length - 2]; answers[answers.length - 1].ok(); await sleep(20);
  const drawn = w.document.getElementById("result").innerHTML; assert.match(drawn, /August|agosto/i);
  slow[late](); await sleep(20);
  assert.equal(w.document.getElementById("result").innerHTML, drawn);
  w.close();
});
