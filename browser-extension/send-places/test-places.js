// node test-places.js  (stubs the DOM; not shipped in the zip)
const assert = require('node:assert/strict'), fs = require('fs');
const src = fs.readFileSync(__dirname + '/background.js', 'utf8');
const fn = src.slice(src.indexOf('function pagePlaces'), src.indexOf('// Opens the NomadSwipe'));
const run = (sel, ld) => new Function('getSelection', 'document', fn + ';return pagePlaces();')(
  () => sel,
  { querySelectorAll: () => ld.map(t => ({ textContent: t })) });
const ld = [JSON.stringify({ '@graph': [
  { '@type': 'TouristAttraction', name: 'Sagrada Família' },
  { '@type': ['Place', 'Thing'], name: 'Park Güell', address: { '@type': 'PostalAddress', name: 'x' } },
  { '@type': 'Article', name: 'Ignored' }, { '@type': 'Museum', name: 'Sagrada Família' }] }), '{bad json'];
assert.equal(run('  Lisbon\nPorto ', ld), '  Lisbon\nPorto ');
assert.equal(run('', ld), 'Sagrada Família\nPark Güell');
assert.equal(run('', []), '');
console.log('ok');
