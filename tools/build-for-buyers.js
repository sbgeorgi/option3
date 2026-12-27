// Run: node tools/build-for-buyers.js  (writes for-<buyer>.html/.js from data/for-buyers.json, skeleton for-travel-agents.*)
// QR (one-off per new slug, needs segno): python -c "import conversion_fix as c;open('static/ns/qr/SLUG.svg','w',newline='').write(c.qr_svg('SLUG'))" from nomadswipe-growth/tools.
const fs = require("node:fs"), path = require("node:path");
const root = path.join(__dirname, "..");
const rd = (f) => fs.readFileSync(path.join(root, f), "utf8");

function build(b, html, js) {
  const one = (re, to) => { // each skeleton line must match exactly once
    const m = html.match(re);
    if (!m || m.length !== 1 && !re.global) throw new Error("skeleton drift: " + re);
    html = html.replace(re, () => to);
  };
  const esc = (s) => s.replace(/&/g, "&amp;");
  one(/Free City Deck Links for Travel Advisors to Send Clients/g, b.title);
  one(/Free for travel advisors: pick a city[^"]*/g, b.desc);
  one(/Builds a NomadSwipe city deck link for a travel advisor to send to clients, in the browser\./, b.app);
  one(/City deck links for travel advisors<\/nav>/, b.crumb + "</nav>");
  one(/<h1>.*<\/h1>/, "<h1>" + b.h1 + "</h1>");
  one(/<p class="lead">.*<\/p>/, '<p class="lead">' + b.lead + "</p>");
  one(/Make a client link/, b.toolH);
  one(/Client or trip tag \(optional\)/, b.tagLabel);
  one(/placeholder="smith-honeymoon"/, 'placeholder="' + b.tagPh + '"');
  one(/<h2>What your client sees<\/h2>\r?\n  <p>.*<\/p>/, "<h2>" + b.seesH + "</h2>\n  <p>" + b.seesP + "</p>");
  one(/mark it as a travel advisor link/, "mark it as " + b.who + " link");
  one(/<strong>Planning trips for clients\?<\/strong>[^<]*/, "<strong>" + b.ctaStrong + "</strong> " + b.ctaP);
  one(/Updated 13 December 2026/, "Updated 19 December 2026");
  one(/"dateModified": "2026-12-13"/, `"dateModified": "2026-12-19"`);
  // A page held out of search (HOLD commits set noindex on the output) keeps the robots line it has on disk, so the revert still releases it.
  const robots = /<meta name="robots" content="[^"]*">/, page = path.join(root, b.slug + ".html");
  const kept = fs.existsSync(page) && fs.readFileSync(page, "utf8").match(robots);
  if (kept) one(robots, kept[0]);
  // Buyers with a website can frame the city card; src names the buyer type in the snippet /embed/ hands out (Be832a4).
  one(/  <p>See also: /, '  <p><strong>Have a website?</strong> <a href="/embed/?src=' + b.src + '">Add five places for your city</a>.</p>\n  <p>See also: ');
  html = html.replace(/for-travel-agents/g, b.slug).replace(/\/go\/app\/agent\//g, "/go/app/" + b.place + "/")
    .replace(/travel-agent/g, b.src).replace(/<a href="for-hosts.html">Guest card for rental hosts<\/a> &middot; /, '<a href="for-hosts.html">Guest card for rental hosts</a> &middot; <a href="for-travel-agents.html">Links for travel advisors</a> &middot; ');
  // The three-step "trip link" section is written per page: an output keeps its own block, a page without one gets none.
  const own = /  <!-- own-places:start -->[\s\S]*?<!-- own-places:end -->\r?\n/;
  const mine = fs.existsSync(page) && fs.readFileSync(page, "utf8").match(own);
  if (mine && !own.test(html)) throw new Error("for-travel-agents.html lost its own-places block; " + b.slug + " would lose its section");
  html = html.replace(own, () => (mine ? mine[0] : ""));
  // A script added to one output alone (for-guides.html: deck-links.js) stays on it.
  const added = '<script src="/deck-links.js" defer></script>';
  if (fs.existsSync(page) && fs.readFileSync(page, "utf8").includes(added)) one(new RegExp('<script src="' + b.slug + '\\.js" defer></script>'), '<script src="' + b.slug + '.js" defer></script>\n' + added);
  const out = js.replace(/for-travel-agents/g, b.slug).replace(/Travel-advisor city links \(B5ff2ae\): city \+ optional client tag/, "Buyer city links (B1319cb, built by tools/build-for-buyers.js): city + optional tag").replace(/\/go\/app\/agent\//g, "/go/app/" + b.place + "/")
    .replace(/travel-agent/g, b.src).replace(/travel advisor/g, b.who.replace(/^an? /, ""));
  const nl = /\r\n/.test(html) ? "\r\n" : "\n"; // keep the checkout's line endings: always writing CRLF failed the test in an LF worktree
  return [html.replace(/\r?\n/g, nl), out];
}

if (require.main === module) {
  const { buyers } = JSON.parse(rd("data/for-buyers.json"));
  for (const b of buyers) {
    const [h, j] = build(b, rd("for-travel-agents.html"), rd("for-travel-agents.js"));
    fs.writeFileSync(path.join(root, b.slug + ".html"), h);
    fs.writeFileSync(path.join(root, b.slug + ".js"), j);
    console.log("wrote", b.slug);
  }
}
module.exports = { build };
