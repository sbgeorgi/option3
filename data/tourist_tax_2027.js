// Writes the 2027 comparison on /tourist-tax.html (between the tt-2027 markers) and data/tourist-tax-2027.csv from the calculator's own rates.
// Run: node data/tourist_tax_2027.js           (--check: writes nothing, exits 1 when page or CSV differ)
const fs = require("node:fs"), path = require("node:path");
const { calc, eur, CITIES, periodOn } = require("../tourist-tax.js");
const ROOT = path.join(__dirname, "..");
const STAYS = [["December 2026", "2026-12-10"], ["February 2027", "2027-02-10"], ["July 2027", "2027-07-10"]];
const BAND = { barcelona: "h4", brussels: "std", florence: "h4", paris: "s4", rome: "h4", venice: "h4" };
// Published changes the calculator does not hold yet. perGuest null = the official page gives no rate for that date.
const LATER = {
  barcelona: { from: "2027-04-01", perGuest: null },
  venice: { from: "2027-04-01", perGuest: 800, read: "2026-12-26",
    source: "https://www.comune.venezia.it/sites/comune.venezia.it/files/documenti/Tributi/ids/TARIFFE%20IDS%20in%20vigore%20dal%2001.04.2027.pdf" }
};
const NOTE = {
  amsterdam: "12.5% becomes 16% on 1 January 2027",
  barcelona: "The city surcharge rises to 6.00 on 1 April 2027; the full rate from then is not published",
  brussels: "Charged per room, not per person; no 2027 change stated on the official page",
  lisbon: "Same for every type of lodging; the city notice states no 2027 change",
  paris: "The city says the 2027 rates equal 2026, subject to later legislation",
  porto: "Same for every type of lodging; no 2027 change stated on the official page",
  prague: "Same for every type of lodging, in koruna; no 2027 change stated on the official page",
  venice: "4-star hotel in the historic centre: 4.50 becomes 8.00 per person per night on 1 April 2027",
  vienna: "5% becomes 8% on 1 July 2027"
};
const NIGHTS = 3, ADULTS = 2, PRICE = 20000;

function cost(k, day) {
  const l = LATER[k];
  if (l && day >= l.from) return l.perGuest === null ? null : l.perGuest * ADULTS * NIGHTS;
  return calc(k, { nights: NIGHTS, guests: ADULTS, rooms: 1, band: BAND[k], period: CITIES[k].periods && periodOn(k, day), priceCents: PRICE }).totalCents;
}
const rows = Object.keys(CITIES).map((k) => {
  const c = CITIES[k], l = LATER[k] || {};
  return { name: c.name, cur: c.currency || "EUR", costs: STAYS.map((s) => cost(k, s[1])), note: NOTE[k] || "No 2027 change stated on the official page",
    links: [[c.source, c.asOf || "2026-12-14"]].concat(l.source ? [[l.source, l.read]] : []) };
});

const day = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const table = `  <div class="tablewrap"><table>
    <thead><tr><th scope="col">City</th>${STAYS.map((s) => `<th scope="col">${s[0]}</th>`).join("")}<th scope="col">What changes</th><th scope="col">Official source</th></tr></thead>
    <tbody>
${rows.map((r) => `      <tr><th scope="row">${r.name}</th>${r.costs.map((v) => `<td>${v === null ? "not published" : eur(v, r.cur).replace(" ", "&nbsp;")}</td>`).join("")}<td>${r.note}</td><td>${r.links.map((l, i) => `<a href="${l[0].replace(/&/g, "&amp;")}" rel="noopener">${i ? "Rates from 1 April 2027" : "Official page"}</a> <span>read ${day(l[1])}</span>`).join("<br>")}</td></tr>`).join("\n")}
    </tbody>
  </table></div>`;
const q = (s) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const csv = "city,currency,stay_december_2026,stay_february_2027,stay_july_2027,note,source_url,read_date,source_url_2,read_date_2\n" +
  rows.map((r) => [r.name, r.cur, ...r.costs.map((v) => (v === null ? "" : (v / 100).toFixed(2))), r.note, ...r.links.flat(), ...(r.links[1] ? [] : ["", ""])].map(q).join(",")).join("\n") + "\n";

const PAGE = path.join(ROOT, "tourist-tax.html"), CSV = path.join(ROOT, "data", "tourist-tax-2027.csv");
const html = fs.readFileSync(PAGE, "utf8"), nl = html.includes("\r\n") ? "\r\n" : "\n";
const mark = /(<!-- tt-2027:start -->\r?\n)[\s\S]*?(\r?\n<!-- tt-2027:end -->)/;
if (!mark.test(html)) throw new Error("tt-2027 markers missing in tourist-tax.html");
const next = html.replace(mark, (_, a, b) => a + table.replace(/\n/g, nl) + b);
if (process.argv.includes("--check")) {
  const old = fs.existsSync(CSV) ? fs.readFileSync(CSV, "utf8").replace(/\r\n/g, "\n") : "";
  if (next !== html || old !== csv) { console.error("stale: run node data/tourist_tax_2027.js"); process.exit(1); }
} else { fs.writeFileSync(PAGE, next); fs.writeFileSync(CSV, csv); console.log(csv); }
