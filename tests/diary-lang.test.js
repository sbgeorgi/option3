// B93e960: the diary page takes the language the app will render in, before cta.js and consent.js read it. node tests/diary-lang.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'travel-diary.html'), 'utf8');
const m = html.match(/<script>(\/\* B93e960[\s\S]*?)<\/script>/);
assert(m && m.index < html.indexOf('/static/consent.js') && m.index < html.indexOf('/static/ns/cta.js'));
const lang = (languages, saved, blocked, region = 'en-US') => {
  const de = { lang: 'en' };
  new Function('document', 'navigator', 'localStorage', 'Intl', m[1])({ documentElement: de }, { languages, language: languages && languages[0] },
    { getItem() { if (blocked) throw new Error('blocked'); return saved || null; } },
    { DateTimeFormat: () => ({ resolvedOptions: () => ({ locale: region }) }) });
  return de.lang;
};
assert.strictEqual(lang(['es-MX', 'en']), 'es');
assert.strictEqual(lang(['pt-BR']), 'pt');
assert.strictEqual(lang(['in-ID']), 'id');
assert.strictEqual(lang(['nl-NL', 'de-DE']), 'de'); // the app skips a language it does not have
assert.strictEqual(lang(['nl-NL']), 'en');
assert.strictEqual(lang(['en-US'], 'pt'), 'pt'); // a language chosen in the app wins
assert.strictEqual(lang(['es-ES'], 'system'), 'es');
assert.strictEqual(lang(['es-ES'], null, true), 'es');
assert.strictEqual(lang(undefined), 'en');
assert.strictEqual(lang(['nl'], null, false, 'de-DE'), 'de'); // the app's last fallback
console.log('ok');
