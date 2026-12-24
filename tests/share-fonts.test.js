// Run: node --test tests/share-fonts.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const css = read("static/ns/fonts/fonts.css");
const own = new Set([...css.matchAll(/font-family:"([^"]+)"/g)].map((m) => m[1]));
const SYSTEM = new Set(["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Georgia", "serif", "sans-serif", "monospace", "inherit"]);

test("shared trip and map pages load only our own fonts, and every family they name resolves", () => {
  for (const page of ["t", "es/t", "pt/t", "m", "es/m", "pt/m"].map((d) => d + "/index.html")) {
    const html = read(page);
    assert.doesNotMatch(html, /fontshare|fonts\.googleapis/i, page);
    assert.ok(html.includes('href="/static/ns/fonts/fonts.css"'), page);
    const stacks = [...html.matchAll(/--f[bd]:([^;}]+)/g)].map((m) => m[1]);
    assert.ok(stacks.length >= 2, page);
    for (const name of stacks.join(",").split(",").map((n) => n.trim().replace(/"/g, ""))) assert.ok(own.has(name) || SYSTEM.has(name), page + ": " + name);
  }
  for (const [, url] of css.matchAll(/url\(\/([^)]+)\)/g)) assert.ok(fs.existsSync(path.join(__dirname, "..", url)), url);
});
