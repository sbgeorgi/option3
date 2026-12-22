var api = typeof browser != 'undefined' ? browser : chrome;
var PAGE = 'https://nomadswipe.com/itinerary-to-map.html';
var MENU = 'send-places';

// Runs inside the page (injected on click only): the selection, else names of schema.org places in JSON-LD.
function pagePlaces() {
  var sel = String(getSelection());
  if (sel.trim()) return sel;
  var TYPE = /^(Place|TouristAttraction|TouristDestination|LandmarksOrHistoricalBuildings|Museum|Park|Beach|Zoo|Aquarium|Castle|CivicStructure|Church)$/;
  var out = [];
  (function walk(n) {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n != 'object') return;
    var t = [].concat(n['@type'] || []);
    if (typeof n.name == 'string' && t.some(function (x) { return TYPE.test(x); })) out.push(n.name.trim());
    Object.keys(n).forEach(function (k) { walk(n[k]); });
  })([].map.call(document.querySelectorAll('script[type="application/ld+json"]'), function (s) {
    try { return JSON.parse(s.textContent); } catch (e) { return null; }
  }));
  return out.filter(function (x, i) { return x && out.indexOf(x) == i; }).slice(0, 40).join('\n');
}

// Opens the NomadSwipe page with the text in the URL hash (a hash is never sent to a server). No text: opens the empty page.
function send(text) {
  text = (text || '').trim().slice(0, 4000);
  api.tabs.create({ url: PAGE + (text ? '#text=' + encodeURIComponent(text) : '') });
}

function fromTab(tab) {
  api.scripting.executeScript({ target: { tabId: tab.id }, func: pagePlaces }).then(
    function (r) { send(r && r[0] && r[0].result); },
    function () { send(''); } // restricted page (about:, store): nothing to read
  );
}

api.runtime.onInstalled.addListener(function () {
  api.contextMenus.create({ id: MENU, title: 'Send places to NomadSwipe map', contexts: ['selection', 'page'] });
});
api.contextMenus.onClicked.addListener(function (info, tab) {
  if (info.menuItemId != MENU) return;
  if (info.selectionText) send(info.selectionText); else fromTab(tab);
});
api.action.onClicked.addListener(fromTab);
