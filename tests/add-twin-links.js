// Idempotent: adds a visible footer link from each EN page to its /pt/ or /es/ twin (from its hreflang alternates).
// Run from repo root: node tests/add-twin-links.js
const fs = require("fs"), path = require("path");
const LABEL = { pt: "Em portugu\u00eas", es: "En espa\u00f1ol" };
const MARK = 'window.nsConsent&&nsConsent.open();return false">Cookie settings</a>';

function twins(html) {
  const head = html.split("</head>")[0], out = [];
  for (const m of head.matchAll(/<link\b[^>]*>/g)) {
    const hl = /hreflang="([^"]+)"/.exec(m[0]), hr = /href="https:\/\/nomadswipe\.com(\/(pt|es)\/[^"]+)"/.exec(m[0]);
    if (hl && hr) out.push({ lang: hl[1], href: hr[1], base: hr[2] });
  }
  return out;
}
function link(t) { return `<a href="${t.href}" hreflang="${t.lang}" lang="${t.lang}">${LABEL[t.base]}</a>`; }

function walk(d, acc = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".") || ["pt", "es", "de", "it", "fr"].includes(e.name) || (e.name === "get.html" && d === ".")) continue; // localized dirs; /get is a noindex QR landing with no footer
    const p = path.join(d, e.name);
    e.isDirectory() ? walk(p, acc) : e.name.endsWith(".html") && acc.push(p);
  }
  return acc;
}
module.exports = { twins, link, walk };

if (require.main === module) {
  for (const f of walk(".")) {
    let html = fs.readFileSync(f, "utf8");
    const t = twins(html);
    if (!t.length) continue;
    const add = t.filter((x) => !html.includes(`<a href="${x.href}" hreflang="${x.lang}"`));
    if (!add.length) continue;
    const i = html.indexOf('<a href="#" onclick="' + MARK);
    if (i < 0) { console.error("no footer anchor in", f); process.exitCode = 1; continue; }
    html = html.slice(0, i) + add.map(link).join(" ") + " " + html.slice(i);
    fs.writeFileSync(f, html);
    console.log("updated", f);
  }
}
