// /m/<code> names the city, says when the invite ended, and keeps its static text when the preview is unavailable.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
async function run(file, reply) {
  const html = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]).find(x => x.includes("$('open').href"));
  const els = {};
  const el = id => els[id] || (els[id] = { style: {}, classList: { add() {} }, textContent: 'static', hidden: false });
  const document = { title: 'static', getElementById: el, documentElement: el('root'), querySelector: () => el('pair') };
  vm.runInNewContext(src, { document, navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile', maxTouchPoints: 5 }, location: { pathname: '/m/abcdef0123' }, fetch: reply, encodeURIComponent });
  await new Promise(setImmediate);
  return { els, document };
}
const ok = body => async () => ({ ok: true, json: async () => body });
for (const [file, live, anon, over] of [
  ['m/index.html', 'maya invited you to swipe Lisbon', 'A friend invited you to swipe Lisbon', 'This invite has ended'],
  ['es/m/index.html', 'maya te invitó a deslizar en Lisbon', 'Un amigo te invitó a deslizar en Lisbon', 'Esta invitación terminó'],
  ['pt/m/index.html', 'maya te convidou para deslizar em Lisbon', 'Um amigo te convidou para deslizar em Lisbon', 'Este convite terminou'],
]) {
  test(file, async () => {
    let r = await run(file, ok({ city: 'Lisbon', sender_name: 'maya', expired: false }));
    assert.equal(r.els.title.textContent, live);
    assert.match(r.els.play.href, /nsmatch/);
    assert.equal(r.document.title, live + ' · NomadSwipe');
    assert.equal((await run(file, ok({ city: 'Lisbon', sender_name: null, expired: false }))).els.title.textContent, anon);
    r = await run(file, ok({ city: null, sender_name: null, expired: true }));
    assert.equal(r.els.title.textContent, over);
    assert.equal(r.els.open.style.display, 'none');
    assert.doesNotMatch(r.els.play.href, /nsmatch/);
    for (const reply of [async () => ({ ok: false, status: 404 }), async () => { throw new Error('offline'); }, ok(null), ok({ message: 'x' }), async () => ({ ok: true, json: async () => { throw new Error('bad'); } })]) {
      r = await run(file, reply);
      assert.equal(r.document.title, 'static');
      assert.notEqual(r.els.open.style.display, 'none');
    }
  });
}
