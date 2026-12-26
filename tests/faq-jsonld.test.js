// Search engines and assistants read the FAQ data, readers see the page: both must state the same facts (Bca1514).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", ldquo: '"', rdquo: '"', lsquo: "'", rsquo: "'", ndash: "-", mdash: "-", middot: "·", euro: "€", pound: "£" };
const plain = s => s
  .replace(/<\/?(?:p|li|h\d|div|br|td|dd|dt|summary|details)\b[^>]*>/gi, " ").replace(/<[^>]+>/g, "")
  .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, h, n) => d ? String.fromCodePoint(+d) : h ? String.fromCodePoint(parseInt(h, 16)) : NAMED[n] ?? (/^[a-z](?:acute|grave|circ|tilde|uml|cedil|ring|caron)$/i.test(n) ? n[0] : m)) // accents are dropped below, so &eacute; is e
  .normalize("NFD").replace(/\p{M}/gu, "")
  .replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[‑–—]/g, "-")
  .replace(/\s+/g, " ").replace(/ ([.,;:!?)])/g, "$1");
const visible = html => plain(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " "));

const esc = s => s.replace(/[\\^$.*+?()[\]{}|\/]/g, "\\$&");

function* answers(o) {
  if (!o || typeof o !== "object") return;
  if (o["@type"] === "Question" && o.acceptedAnswer?.text) yield [o.name, o.acceptedAnswer.text];
  for (const v of Object.values(o)) yield* answers(v);
}
// The page may end a sentence with a pointer to a source or another page ("..., or read X"), so closing marks are not compared.
const missing = html => {
  const seen = visible(html), out = [];
  for (const [, json] of html.matchAll(/<script\b[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi))
    for (const [q, a] of answers(JSON.parse(json)))
      for (const [i, s] of plain(a).trim().split(/(?<=[.!?])\s+/).entries()) {
        // The first sentence must follow its own question; no match may stop inside a longer word or number ($5 in $5.99).
        const at = i ? "" : esc(plain(q).trim()) + "\\s*";
        if (!new RegExp(at + esc(s.replace(/[.!?)]+$/, "")) + "(?![\\p{L}\\p{N}]|[.,]\\d)", "u").test(seen)) out.push(`${q}: ${s}`);
      }
  return out;
};

test("the check sees a stale answer", () => {
  const page = t => `<script type="application/ld+json">${JSON.stringify({ "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: "Q", acceptedAnswer: { "@type": "Answer", text: t } }] })}</script><h3>Q</h3><p>It costs <b>$5</b>, see <a href="x">prices</a>.</p><p>Yes. Plus costs $7.99.</p>`;
  assert.deepEqual(missing(page("It costs $5.")), []);
  assert.deepEqual(missing(page("It costs $4.")), ["Q: It costs $4."]);
  assert.deepEqual(missing(page("Yes.")), ["Q: Yes."]);
  assert.deepEqual(missing(page("It costs $5. Plus costs $7.")), ["Q: Plus costs $7."]);
});

test("every FAQ answer in the page data is on the page", () => {
  const files = execFileSync("git", ["ls-files", "*.html"], { encoding: "utf8", maxBuffer: 1 << 24 }).split("\n").filter(Boolean);
  const bad = [];
  let pages = 0;
  for (const f of files) {
    const html = fs.readFileSync(f, "utf8");
    if (!html.includes("FAQPage")) continue;
    pages++;
    for (const m of missing(html)) bad.push(`${f} | ${m}`);
  }
  assert.ok(pages > 100, `${pages} FAQ pages found`);
  assert.deepEqual(bad, []);
});
