// Writes data/carry-on-limits.csv from data/carry-on-limits.json, one row per airline.
// Run after any change to the JSON: node data/carry_on_csv.js   (tests/carry-on-table.test.js fails while they differ)
const fs = require("node:fs"), path = require("node:path");

const EU_FREE_ITEM = [40, 30, 15]; // cm, Regulation (EU) 2026/2202: free personal item from 23 October 2027
const HEAD = ["airline", "cabin_side_1", "cabin_side_2", "cabin_side_3", "cabin_sum_of_sides", "cabin_unit", "cabin_weight", "cabin_weight_unit", "cabin_note",
  "personal_side_1", "personal_side_2", "personal_side_3", "personal_sum_of_sides", "personal_unit", "personal_weight", "personal_weight_unit", "personal_note",
  "personal_at_least_40x30x15_cm", "source_url", "read_on"];

function holdsEuItem(l) {
  if (!l || !l.d) return "";
  const k = l.u === "in" ? 2.54 : 1, s = l.d.map((x) => x * k).sort((a, b) => b - a);
  return EU_FREE_ITEM.every((x, i) => s[i] >= x) ? "yes" : "no";
}
function csv(data) {
  const q = (v) => (v == null ? "" : /[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const limit = (l) => { const d = (l && l.d) || ["", "", ""]; return [...d, l && l.sum, l && (l.d || l.sum) ? l.u : "", l && l.w, l && l.w != null ? l.wu : "", l && l.note]; };
  const rows = data.airlines.map((a) => [a.name, ...limit(a.cabin), ...limit(a.personal), holdsEuItem(a.personal), a.url, a.verified]);
  return "\ufeff" + [HEAD, ...rows].map((r) => r.map(q).join(",")).join("\r\n") + "\r\n";
}
module.exports = { csv, holdsEuItem };

if (require.main === module) {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, "carry-on-limits.json"), "utf8"));
  fs.writeFileSync(path.join(__dirname, "carry-on-limits.csv"), csv(data));
}
