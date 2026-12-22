// Applies owner-confirmed place details (verified by email first) to the static city pages.
// Entries live in netlify/lib/owner-confirmed.json (not published; no emails): {page, place, website?, hours?, closed?, confirmed}.
//   node netlify/lib/owner-confirmed.mjs          apply every entry to its page, in place (idempotent)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function badge({ website, hours, closed, confirmed }) {
  const bits = [];
  if (closed) bits.push('permanently closed');
  else if (hours) bits.push(`hours: ${esc(hours)}`);
  if (!closed && website) {
    if (!/^https?:\/\/[^\s"<>]+$/.test(website)) throw new Error(`bad website: ${website}`);
    bits.push(`<a href="${esc(website)}" rel="noopener">official site</a>`);
  }
  return ` <span class="ns-owner" data-owner-confirmed="${esc(confirmed)}">Confirmed by owner${bits.length ? ': ' + bits.join(' &middot; ') : ''}.</span>`;
}

// shortcut: matches the first <li><strong>PLACE</strong> only, one li per place; upgrade if a place repeats on a page.
export function applyEntry(html, entry) {
  const start = html.indexOf(`<li><strong>${esc(entry.place)}</strong>`);
  if (start < 0) throw new Error(`place not found: ${entry.place}`);
  const end = html.indexOf('</li>', start);
  const li = html.slice(start, end);
  if (li.includes('data-owner-confirmed')) return html;
  return html.slice(0, end) + badge(entry) + html.slice(end);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const entries = JSON.parse(readFileSync(new URL('./owner-confirmed.json', import.meta.url), 'utf8'));
  for (const e of entries) {
    const f = root + e.page;
    writeFileSync(f, applyEntry(readFileSync(f, 'utf8'), e));
  }
  console.log(`applied ${entries.length} entries`);
}
