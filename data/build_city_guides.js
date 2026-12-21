// Builds data/city-guides.json (city -> best guide page) from the /alternatives slugs, then rewrites the city-finder block
// (<!-- cf:start --> ... <!-- cf:end -->) in index.html and get.html. Run: node data/build_city_guides.js
// Cities come only from slugs that name one: <city>-N-day-itinerary, N-days-in-<city>-itinerary, best-travel-app-for-<city>,
// how-to-plan-a-trip-to-<city>, trip-planner-app-<place>, and <a>-vs-<b> when both are already known cities.
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const NAME = { nyc: "New York City", "abu-dhabi": "Abu Dhabi", "buenos-aires": "Buenos Aires", "las-vegas": "Las Vegas", "mexico-city": "Mexico City", "new-zealand": "New Zealand" };
const SKIP = new Set(["driving", "cruises"]);
const title = (s) => NAME[s] || s.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

const slugs = fs.readdirSync(path.join(root, "alternatives")).filter((f) => f.endsWith(".html") && f !== "index.html").map((f) => f.slice(0, -5));
const found = {}; // city slug -> [{rank, slug}]
const add = (c, rank, slug) => { if (!SKIP.has(c)) (found[c] = found[c] || []).push({ rank, slug }); };
const rules = [
  [0, /^(.+)-(?:\d+|two|three)-days?-itinerary$/], [0, /^\d+-days-in-(.+)-itinerary$/],
  [1, /^best-travel-app-for-(.+)$/], [1, /^trip-planner-app-(.+)$/], [2, /^how-to-plan-a-trip-to-(.+)$/],
];
for (const s of slugs) for (const [rank, re] of rules) { const m = re.exec(s); if (m) add(m[1] === "nyc" || m[1] === "5-days-in-nyc" ? "nyc" : m[1], rank, s); }
for (const s of slugs) { const m = /^(.+)-vs-(.+)$/.exec(s); if (m && found[m[1]] && found[m[2]]) { add(m[1], 3, s); add(m[2], 3, s); } }

const cities = Object.keys(found).sort().map((c) => {
  const best = found[c].sort((a, b) => a.rank - b.rank || a.slug.localeCompare(b.slug))[0];
  return { name: title(c), url: "/alternatives/" + best.slug + ".html" };
}).sort((a, b) => a.name.localeCompare(b.name));
fs.writeFileSync(path.join(root, "data", "city-guides.json"), JSON.stringify({ cities }, null, 1) + "\n");

const block = (page) => `<!-- cf:start -->
<style>.cf{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.75rem 0}.cf label{font-size:14px}.cf input{flex:1 1 11rem;max-width:18rem;min-height:44px;box-sizing:border-box;padding:.4rem .8rem;font:inherit;font-size:16px;color:#20201E;background:#fff;border:1px solid #8a8a85;border-radius:10px}.cf button{min-height:44px;padding:.4rem 1rem;font:inherit;font-size:16px;color:#fff;background:#00456B;border:0;border-radius:10px;cursor:pointer}.cf a{font-size:14px}.cf .cf-n{flex-basis:100%;margin:0;font-size:14px}</style>
<form class="cf" data-city-finder data-page="${page}" action="/alternatives/" method="get" role="search">
  <label for="cf-q-${page}">Find your city guide</label>
  <input id="cf-q-${page}" name="q" type="search" list="cf-list-${page}" autocomplete="off" placeholder="Lisbon, Rome, Chicago" enterkeyhint="go">
  <button type="submit">Go</button>
  <a href="/alternatives/">All guides</a>
  <datalist id="cf-list-${page}">${cities.map((c) => `<option value="${c.name}" data-u="${c.url}"></option>`).join("")}</datalist>
  <p class="cf-n" role="status" aria-live="polite" hidden></p>
</form>
<script src="/city-finder.js" defer></script>
<!-- cf:end -->`;

// anchors: first insertion goes after the home lede block / the get.html h1; later runs replace the marked block
const pages = { index: ['  </section>\n\n  <nav class="trips', "  </section>\n", "index"], get: ['    <h1>Get NomadSwipe<br>on your phone.</h1>\n', "", "get"] };
for (const [f, [anchor, tail, page]] of Object.entries(pages)) {
  const p = path.join(root, f + ".html");
  let h = fs.readFileSync(p, "utf8");
  const nl = h.includes("\r\n") ? "\r\n" : "\n";
  const b = block(page).replace(/\n/g, nl);
  if (h.includes("<!-- cf:start -->")) h = h.replace(/<!-- cf:start -->[\s\S]*?<!-- cf:end -->/, () => b);
  else {
    const a = anchor.replace(/\n/g, nl);
    const i = h.indexOf(a);
    if (i < 0) throw new Error("anchor not found in " + f);
    // index.html: insert before the closing </section> of .intro; get.html: right after the h1
    h = f === "index" ? h.slice(0, i) + "    " + b + nl + h.slice(i) : h.slice(0, i + a.length) + b + nl + h.slice(i + a.length);
  }
  fs.writeFileSync(p, h);
}
console.log(cities.length + " cities");
