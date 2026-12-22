import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEntry } from '../lib/owner-confirmed.mjs';

const page = '<ol><li><strong>Café A&amp;B</strong>: coffee.</li><li><strong>Other</strong>: x.</li></ol>';

test('adds badge, hours and site link to the right card only, idempotent', () => {
  const e = { place: 'Café A&B', website: 'https://cafe.example/?a=1&b=2', hours: 'Mon-Fri 8-17', confirmed: '2026-12-13' };
  const out = applyEntry(page, e);
  assert.match(out, /coffee\. <span class="ns-owner"[^>]*>Confirmed by owner: hours: Mon-Fri 8-17 &middot; <a href="https:\/\/cafe\.example\/\?a=1&amp;b=2" rel="noopener">official site<\/a>\.<\/span><\/li><li><strong>Other<\/strong>: x\.<\/li>/);
  assert.equal(applyEntry(out, e), out);
});

test('closed place drops hours and site; bad website and unknown place throw', () => {
  const out = applyEntry(page, { place: 'Other', website: 'https://x.example', hours: '9-5', closed: true, confirmed: '2026-12-13' });
  assert.match(out, /Confirmed by owner: permanently closed\./);
  assert.doesNotMatch(out, /official site|hours/);
  assert.throws(() => applyEntry(page, { place: 'Other', website: 'javascript:alert(1)', confirmed: 'x' }), /bad website/);
  assert.throws(() => applyEntry(page, { place: 'Nope', confirmed: 'x' }), /place not found/);
});
