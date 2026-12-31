/* Itinerary to map: pasted text -> place lines -> Photon (OSM POIs) geocoding, Open-Meteo backup -> Leaflet map, KML and CSV. Plain JS, no deps besides Leaflet. */
(function () {
  var MAX_LINES = 40;
  var GEO = "https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=";
  // Open-Meteo knows towns, not venues (a 12-name probe placed 4 and put Sagrada Familia in Chile); Photon searches OSM POIs, biased to the trip's city.
  var PHOTON = "https://photon.komoot.io/api/?limit=5&lang=en&q=";
  // Verbs and meal words that start an itinerary line but are not part of the place name.
  var LEAD = /^(?:(?:morning|noon|afternoon|evening|night|lunch|dinner|breakfast|brunch|mañana|mediodía|tarde|noche|desayuno|almuerzo|comida|cena|manhã|noite|almoço|jantar|café da manhã|matin|midi|après-midi|soir|soirée|petit[- ]déjeuner|déjeuner|dîner|morgens?|vormittags?|mittags?|nachmittags?|abends?|frühstück|mittagessen|abendessen)\s*[:\-–—]\s*|(?:desayuno|almuerzo|comida|cena|almoço|jantar|café da manhã|petit[- ]déjeuner|déjeuner|dîner|frühstück|mittagessen|abendessen|visita|visite|besuch)\s+(?:en el|en la|en|al|a la|a|no|na|em|ao|à la|à|au|chez|du|de la|des|der|im|in der|in|am|bei)\s+|(?:visit|explore|see|walk to|walk through|stop at|check out|check in at|lunch at|dinner at|breakfast at|drinks at|head to|go to|arrive in|arrive at|tour(?!\s+(?:eiffel|montparnasse|de|du|saint)\b)|stroll through|stroll along)\s+)/i;

  var WEEK = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  var WD = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/i;
  var dayOf = function (s) { var m = WD.exec(s); return m ? WEEK.indexOf(m[1].toLowerCase()) : null; };

  // "Day 2", and the same heading in Spanish, Portuguese, French and German plans.
  var DAYLINE = /^\W*(?:day|d[ií]a|jour|tag)\s*(\d+)/i;
  // "10h00", "9h30", and "10h" from 7 to 23: "2h" and "24h in Rome" are lengths.
  var HCLOCK = /^\s*(\d{1,2})\s?h(?:(\d{2})(?!\d)|(?![\p{L}\d])(?!\s+(?:in|en|em|à)\s))/iu;
  function hTime(s) { var m = HCLOCK.exec(s); return m && (m[1] > (m[2] ? 4 : 6) && m[1] < 24 && !(m[2] > 59)) ? m[1] * 60 + +(m[2] || 0) : null; }
  // Table headers whose column holds the place, what is done there, the city, the time or the day.
  var COLS = {
    place: /^(?:places?|attractions?|sights?|venues?|where|location|stop|lugar|lugares|sitio|local|ort|lieu)\b/,
    act: /^(?:activity|activities|what|actividad|actividades|atividade|atividades|aktivitat|activite|activites)\b/,
    city: /^(?:city|town|ciudad|cidade|stadt|ville)\b/, time: /^(?:time|hour|hora|horario|uhrzeit|zeit|heure)\b/, day: /^(?:day|weekday|dia|tag|jour)\b/
  };
  var cellsOf = function (row) { return row.trim().replace(/^\||\|$/g, "").split("|").map(function (c) { return c.replace(/[*_`]+/g, "").trim(); }); };
  function columns(header) {
    var at = { place: [], act: [], city: [], time: [], day: [] }, head = cellsOf(header);
    at.n = head.length;
    head.forEach(function (c, i) { for (var k in COLS) if (COLS[k].test(norm(c))) return void at[k].push(i); });
    return at.place.length || at.act.length ? at : null;
  }

  // Clock time to minutes after midnight. shortcut: a bare "2:00" reads as afternoon (1-6 -> PM), 13+ as 24h; upgrade if real plans say otherwise.
  function toMin(h, m, ap) {
    h = +h; m = +(m || 0);
    if (h > 24 || m > 59) return null;
    if (ap) h = h % 12 + (/p/i.test(ap) ? 12 : 0);
    else if (h >= 1 && h <= 6) h += 12;
    return h * 60 + m;
  }
  function timeOf(s) {
    var h = hTime(s);
    if (h != null) return h;
    var m = /^\s*(\d{1,2})(?::(\d{2})\s*(am|pm)?|\s*(am|pm))\b/i.exec(s) || /\b(?:at|@)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(s);
    return m ? toMin(m[1], m[2], m[3] || m[4]) : null;
  }

  // One entry per useful line, in order, de-duplicated, at most `max`: {name, weekday (0=Sunday), min (minutes after midnight)}; weekday and min are null when the plan gives none.
  // Free text is a guess: the user can edit the box and rerun. `start` is the weekday of Day 1 when the user knows it.
  function scan(text, max, start, keep) {
    var seen = {}, out = [], day = null, headWd = null, headCity = null, first = true, cols = null, before = null;
    String(text || "").split(/\r?\n/).forEach(function (raw, i, lines) {
      if (out.length >= (max || MAX_LINES)) return;
      var row = null, rowCity = null, s0 = raw;
      if (cols && raw.indexOf("|") < 0) { if (cols.city.length) headCity = before; cols = null; }
      if (!(keep && Object.prototype.hasOwnProperty.call(keep, raw.trim()))) {
        var title = first && raw.trim() !== "";
        if (title) first = false;
        var next = title && lines.slice(i + 1).filter(function (l) { return l.trim(); })[0];
        // Only a line right above "Day 1" is a title: elsewhere "Rome 3 days" may be a stop of a route, as a line with nights always may.
        if (next && !/^\s*(?:[-*•·+]|\d+[.)])\s/.test(raw) && planTitle(raw) && DAYLINE.test(next) && !/\bnights?\b/i.test(raw)) { if (cityHeading(raw)) headCity = known(raw); return; }
        var link = /^[\s<(*_>•·+-]*(?:\d+[.)]\s*)?(https?:\/\/\S+)\s*$/i.exec(raw), named = link && /\/maps\/place\/([^\/@?]+)/.exec(link[1]);
        if (link && !named) return; // a bare link names no place
        if (named) try { raw = decodeURIComponent(named[1].replace(/\+/g, " ")); } catch (e) { return; }
        if (/^[\s*]*dates?\s*:/i.test(raw) || /^\W*made with\b.*nomadswipe\.com/i.test(raw)) return; // our template's Copy text
        if (/^[\s*]*city\s*:/i.test(raw)) { headCity = known(raw); return; }
        var rule = lines[i + 1] || ""; // the row above |---|---| is the table's header, unless it carries the day or a time
        if (raw.indexOf("|") > -1 && /^[\s|:-]+$/.test(rule) && rule.indexOf("--") > -1 && rule.indexOf("|") > -1 && !DAYLINE.test(raw) && dayOf(raw) == null && timeOf(raw.replace(/^[\s|*]+/, "")) == null) { if (cityHeading(raw)) headCity = known(raw); cols = columns(raw); before = headCity; return; }
        if (cols && !/^[\s|:-]+$/.test(raw)) row = cellsOf(raw);
      }
      var said = function (at) { return cols[at].map(function (c) { return row[c] || ""; }).filter(Boolean); };
      if (row) { // a table whose header names its columns
        var dc = said("day")[0] || "", dn = DAYLINE.exec(dc) || /^\W*(\d{1,2})\W*$/.exec(dc), cc = said("city")[0];
        if (dn) { day = +dn[1]; headWd = null; }
        if (dayOf(dc) != null) headWd = dayOf(dc);
        if (cc) headCity = known(cc) || townIn(cc) || [];
        var names = said("place").concat(said("act"), row.slice(cols.n)).filter(function (c) { return /\p{L}/u.test(c) && !CLOCK.test(c) && !SPAN.test(c); });
        var bare = function (c) { return cityHeading(c) || TOWNLIST.indexOf(norm(c)) > -1; }, pick = names.filter(function (c) { return !bare(c); })[0];
        if (!names.length) return;
        if (pick && !cc && names[0] !== pick) rowCity = known(names[0]) || townIn(names[0]);
        s0 = pick || names[0];
      }
      var dm = !row && DAYLINE.exec(raw);
      if (dm) { // "Day 2: ..." lines are headings, not places
        day = +dm[1]; headWd = dayOf(raw); headCity = headingCity(raw, text);
        if (headCity && !headCity.length && !/^\W*day/i.test(raw)) headCity = null; // "Lisboa", "Roma": a name we do not read says nothing about the city
        return;
      }
      if (!row && cityHeading(raw)) headCity = known(raw);
      else if (!row && townHeading(raw) && townIn(raw)) headCity = townIn(raw);
      if (!row && /^\W*week\s*\d+/i.test(raw)) return;
      if (/nomadswipe\.com\/itinerary-to-map/i.test(raw)) return; // the prompt pack's closing map link is not a place
      if (/^[\W_]*(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)[\W_]*$/i.test(raw)) { headWd = dayOf(raw); return; }
      var s = (row ? s0 : raw)
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")      // markdown links keep their text
        .replace(/[*_`#>~]+/g, " ")
        .replace(/^\s*(?:[-•·+]|\d+[.)])\s+/, "")
        .replace(/^(?:\s|\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}]|\uFE0F|\u200D)+/u, "");
      // "| 9:00 | Colosseum |" (cut at the colon it would name nothing) and our template's lines: the place is the first cell that is no time, date, number or bare city.
      // shortcut: a table without a header row ("| Monday | Colosseum |") stays one long line.
      var cells = /^\s*\|\s*\d+:/.test(s) || (s.indexOf("|") > -1 && /nomadswipe\.com\/itinerary-template/i.test(text)) ? s.split("|").map(function (c) { return c.trim(); }).filter(Boolean) : [];
      if (CLOCK.test(cells[0]) && timeOf(cells[0]) != null) {
        var spots = cells.slice(1).filter(function (c) { return !CLOCK.test(c) && !SPAN.test(c) && norm(c).split(" ").some(function (w) { return !NOTPLACE.test(w); }) && /\p{L}/u.test(c); });
        var town = spots.filter(function (c) { return cityHeading(c) || ("|" + TOWNS + "|").indexOf("|" + norm(c) + "|") > -1; })[0];
        var spot = spots.filter(function (c) { return c !== town; })[0] || town;
        if (spot) { s = cells[0] + " " + spot; if (town && town !== spot) rowCity = known(town); }
      }
      var min = row && said("time").length ? timeOf(said("time")[0]) : timeOf(s);
      if (hTime(s) != null) s = s.replace(/^\s*\d{1,2}\s?h(?:\d{2})?(?:\s*(?:-|–|—|to|à|a|às|bis)\s*\d{1,2}\s?h(?:\d{2})?)?\s*[:\-–—]?\s*/i, "");
      s = s.replace(/^\s*\d{1,2}(?::\d{2}\s*(?:am|pm)?|\s*(?:am|pm))(?:\s*(?:-|–|—|to)\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?\s*[:\-–—]?\s*/i, "")
        .trim();
      s = s.replace(LEAD, "").replace(LEAD, "").replace(/^the\s+/i, "");
      s = s.replace(/^([^|]+?)\s*\|[^|]*\|\s*(.+)$/, "$1, $2"); // "Place | category | area" (the prompt-pack format) -> "Place, area"; the area gives the city fallback
      s = s.replace(/(^|,\s*)(St|Ste|Mt|Ft|Dr|Av)\.\s+(?=\S)/g, "$1$2 "); // "St. Peter's Basilica" is one name, not a sentence end
      s = s.split(/\s[-–—]\s|:|\(|\.\s/)[0].replace(/[\s,;]+$/, "").trim();
      if (keep && Object.prototype.hasOwnProperty.call(keep, raw.trim())) s = raw.trim(); // a pinned line is our own place name: never cut it
      if (s.length < 2 || s.length > 80 || !/[A-Za-zÀ-￿]/.test(s)) return;
      var key = s.toLowerCase();
      if (seen[key]) return;
      seen[key] = 1;
      var wd = row ? null : dayOf(raw);
      if (wd == null) wd = headWd != null ? headWd : (day != null && start != null ? (start + day - 1) % 7 : null);
      var stop = { name: s, weekday: wd, min: min };
      if (rowCity || headCity) stop.city = rowCity || headCity;
      out.push(stop);
    });
    return out;
  }
  // Three shapes the scanner alone reads as nothing: chat lines ("[12/28/26, 9:15 PM] Ben: Belem Tower"), a plan of only "Day 1: A, B" lines, one line of names.
  function unfold(text, keep) {
    var kept = function (l) { return keep && Object.prototype.hasOwnProperty.call(keep, l.trim()); };
    var bare = function (s) { return cityHeading(s) || TOWNLIST.indexOf(norm(s)) > -1; };
    var parts = function (s) { return s.split(/\s*[,;]\s*/).map(function (p) { var cut = /^(.+?)\s+[-–—]\s+(.+)$/.exec(p); if (cut && bare(cut[1])) p = cut[2]; return p.replace(/^.*:\s+/, "").replace(/\.$/, "").trim(); }).filter(Boolean); };
    var named = function (p) { return !/^\p{Ll}/u.test(p); };
    var lines = String(text || "").split(/\r?\n/).map(function (l) {
      return kept(l) ? l : l.replace(/^[\u200e\s]*\[?\d{1,4}[.\/-]\d{1,2}[.\/-]\d{1,4},?\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:[ap]\.?\s?m\.?)?(?:\]|\s+-)\s*[^:]{1,40}:\s+/i, "");
    });
    var full = lines.filter(function (l) { return l.trim(); }), rest = DAYLINE.test(full[0]) ? full : full.slice(1);
    if (full.length === 1 && !kept(full[0]) && !/[\d:|()]/.test(full[0])) {
      var p = parts(full[0]);
      // shortcut: five names or more, so an address in four parts stays whole; four places on one line stay one entry
      if (p.length > 4 && p.every(named) && !p.some(bare) && !/stra(?:ss|ß)e$|\b(?:street|road|avenue|rue|via|calle|rua)\b/i.test(p[1])) return p.join("\n");
    }
    if (rest.length && rest.every(function (l) { return DAYLINE.test(l) && !kept(l); })) return lines.map(function (l) {
      var m = DAYLINE.test(l) && /^\W*\p{L}+\s*\d+\s*[:\-–—]\s+(\D.*)$/u.exec(l);
      return m ? [l].concat(parts(m[1]).filter(function (x) { return named(x) && !bare(x) && dayOf(x) == null && !/^(?:arriv|depart|travel|fly|flight|free|rest|relax|return|home|check|leisure|drive|transfer|train)/i.test(x); }).map(function (x) { return "- " + x; })).join("\n") : l;
    }).join("\n");
    return lines.join("\n");
  }
  function splitLines(text, max) { return scan(text, max).map(function (x) { return x.name; }); }
  function parseStops(text, max, start, keep) { return scan(unfold(text, keep), max, start, keep); }

  // ---- Reality check: match stops to the deck snapshot (data/place-status-*.json) and test stored hours against the planned day and time.
  var norm = function (s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().replace(/^(?:the|a|an) /, "");
  };
  var ALIAS = { "new york": "New York City", nyc: "New York City" };

  // Cities of the snapshot that the pasted text names; null when none, so every city is searched.
  function citiesIn(text, places) {
    var t = " " + norm(text) + " ", seen = {}, out = [];
    places.forEach(function (p) { seen[p.k] = 1; });
    Object.keys(seen).concat(Object.keys(ALIAS)).forEach(function (c) {
      var city = ALIAS[c] || c; // "New York City" also holds "new york": one city, once
      if (t.indexOf(" " + norm(c) + " ") > -1 && out.indexOf(city) < 0) out.push(city);
    });
    return out.length ? out : null;
  }

  // Words a name may carry or lack without meaning another place; KIND words alone never identify a place.
  var EXTRA = /^(?:the|a|an|of|de|del|da|di|do|la|le|les|el|du|des|y|and|basilica)$/;
  var KIND = /^(?:museum|basilica|cathedral|church|temple|park|tower|market|palace|castle|gallery|garden|gardens|square|station|bridge|beach|cafe|coffee|bar|restaurant|hotel|house|hall|center|centre|central|street|old|new|city|town|national|royal|art|modern|food)$/;
  function key(n, city) {
    var t = " " + n + " ";
    Object.keys(ALIAS).filter(function (a) { return ALIAS[a] === city; }).concat(city).forEach(function (c) { t = t.split(" " + norm(c) + " ").join(" "); });
    return t.trim().split(" ").filter(function (w) { return w && !EXTRA.test(w); });
  }

  // Exact name wins, then the same name once the city and filler words are dropped from both; otherwise the shortest deck name that contains the whole query as words (query at least 60% of it, so "Sagrada Família" does not land on a café named after it). Containment only in the first snapshot: in the newer files an area name ("Covent Garden") would land on a venue. shortcut: no fuzzy spelling or translation, upgrade if misses pile up.
  function matchPlace(name, places, cities, asIs) {
    var q = norm(String(name).split(",")[0]);
    if (q.length < 5) return null;
    var best = null, bs = 0;
    for (var i = 0; i < places.length; i++) {
      var p = places[i];
      if (cities && cities.indexOf(p.k) < 0) continue;
      var n = p._n || (p._n = norm(p.n));
      if (n === q) return p;
      var qk = key(q, p.k);
      if (qk.every(function (w) { return KIND.test(w); })) continue;
      var score = !asIs && qk.join(" ") === key(n, p.k).join(" ") ? 1 + 1 / n.length : !p._x && BASE.indexOf(p.k) > -1 && (" " + n + " ").indexOf(" " + q + " ") > -1 && q.length / n.length >= 0.6 ? q.length / n.length : 0;
      if (score > bs) { best = p; bs = score; }
    }
    return best;
  }

  // The first snapshot holds BASE; MORE files (new cities, plus Barcelona cards added since) are fetched only when the text names the city (the first one is already 480 KB).
  var BASE = ["Athens", "Barcelona", "Buenos Aires", "Chiang Mai", "Chicago", "Lisbon", "Mexico City", "New York City", "Porto", "Tucson"];
  var MORE = ["Bangkok", "Barcelona", "Kyoto", "London", "Madrid", "Munich", "Paris", "Rome", "San Francisco", "Tokyo"];
  function known(text) { return citiesIn(text, BASE.concat(MORE).map(function (k) { return { k: k }; })); }
  var isBase = function (c) { return BASE.indexOf(c) > -1; };
  // Words that are not places: dates, times, parts of a day or plan, and the countries and states of the known cities.
  var NOTPLACE = /^(?:\d+(?:st|nd|rd|th|am|pm|h)?|am|pm|noon|midnight|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|mon|tue|wed|thu|fri|sat|sun|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|days?|nights?|morning|afternoon|evening|arrival|arrive|arriving|departure|depart|departing|check|in|out|at|on|the|a|an|of|and|or|to|from|for|with|near|then|optional|free|rest|explore|exploring|sightseeing|highlights|tour|trip|walk|walking|lunch|dinner|breakfast|brunch|drinks|coffee|museums?|art|history|culture|food|markets?|shopping|parks|old|town|city|center|centre|first|last|final|welcome|back|home|flight|travel|relax|leisure|france|uk|united|kingdom|england|japan|italy|usa|us|states|america|spain|germany|thailand|greece|argentina|mexico|portugal|ny|il|az|ca)$/;
  function elsewhere(s) {
    var t = " " + norm(s) + " ";
    (known(s) || []).concat(Object.keys(ALIAS)).forEach(function (c) { t = t.split(" " + norm(c) + " ").join(" "); });
    return t.trim().split(" ").some(function (w) { return w && !NOTPLACE.test(w); });
  }
  // Districts of one city. A title of nothing but these keeps that city; any other word may be another town ("Nuremberg & Bamberg",
  // "Girona's Jewish Quarter"), so names many towns share ("Old Town", "Jewish Quarter") stay off. shortcut: three cities, add as themed titles miss.
  var AREAS = { Paris: ["montmartre", "le marais", "marais", "latin quarter"], London: ["westminster", "south bank"], Barcelona: ["gothic quarter", "el born"] };
  function areaTitle(raw, city) {
    var had = " " + norm(raw) + " ", t = had;
    (AREAS[city] || []).forEach(function (a) { t = t.split(" " + a + " ").join(" "); });
    return t !== had && !elsewhere(t);
  }
  // A day heading's cities; [] when it names a place that is not a known city (also "London to Oxford"), null when it names none.
  // An area title keeps the city of a text that names only one, unless it reads as travel.
  function headingCity(raw, text) {
    var cities = known(raw);
    if (!elsewhere(raw)) return cities;
    if (!cities && townAlone(raw)) return townIn(raw);
    if (cities) return /\b(?:to|day trip)\b/i.test(raw) ? [] : cities;
    var all = known(text);
    return all && all.length === 1 && areaTitle(raw, all[0]) && !/\b(?:to|from|transfer|excursion|(?:day|side)[ -]?trips?)\b|→|->/i.test(raw) ? all : [];
  }
  // The city the last place after a comma names ("Pantheon, Rome"); [] when that place is not a known city, null when none.
  function lineCity(line) {
    var parts = String(line).split(",").slice(1);
    for (var i = parts.length - 1; i >= 0; i--) {
      var cities = known(parts[i]);
      if (cities) return cities;
      if (elsewhere(parts[i])) return [];
    }
    return null;
  }
  // A line that only titles a part of the plan with a city: "Rome", "## Paris", "Paris - Day 1", "Monday in Porto:".
  function cityHeading(raw) {
    var cities = known(raw);
    if (!cities) return false;
    if (/^\s*#|:\W*$/.test(raw)) return true;
    var t = " " + norm(raw) + " ";
    cities.concat(Object.keys(ALIAS)).forEach(function (c) { t = t.split(" " + norm(c) + " ").join(" "); });
    return t.trim().split(" ").every(function (w) { return /^(?:|\d+(?:st|nd|rd|th)?|days?|nights?|in|and|to|trip|(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december)$/.test(w); });
  }
  // The plan's title joins a listed city to another overnight city: "Barcelona and Malaga", "Malaga, flight from Barcelona". Then
  // the listed city says nothing about a day that names no city. Only the cities below count: any other word ("Rome & Vatican",
  // "Flying to Rome", "Paris and Beyond") keeps the listed city's answer.
  // shortcut: day-trip towns and names that are also words (Nice, Split, Cork, Bath) are left out; add a city here when a real plan needs it.
  var TOWNS = "malaga|seville|sevilla|granada|valencia|bilbao|san sebastian|cordoba|palma|ibiza|coimbra|faro|lagos|madeira|marseille|lyon|bordeaux|strasbourg|toulouse|" +
    "florence|firenze|venice|venezia|milan|milano|naples|napoli|turin|bologna|verona|palermo|catania|bari|berlin|hamburg|cologne|frankfurt|dresden|nuremberg|stuttgart|" +
    "vienna|salzburg|innsbruck|zurich|geneva|lucerne|prague|budapest|krakow|warsaw|bratislava|ljubljana|zagreb|dubrovnik|belgrade|sofia|bucharest|istanbul|" +
    "amsterdam|rotterdam|brussels|bruges|antwerp|ghent|copenhagen|stockholm|oslo|helsinki|reykjavik|tallinn|riga|vilnius|edinburgh|glasgow|manchester|liverpool|dublin|belfast|galway|" +
    "santorini|mykonos|crete|heraklion|chania|naxos|paros|rhodes|corfu|thessaloniki|marrakech|marrakesh|fez|casablanca|cairo|dubai|tel aviv|jerusalem|" +
    "osaka|hiroshima|nagoya|fukuoka|sapporo|kanazawa|seoul|busan|taipei|hong kong|singapore|kuala lumpur|hanoi|ho chi minh city|da nang|hoi an|siem reap|phnom penh|luang prabang|phuket|krabi|koh samui|pai|bali|ubud|" +
    "boston|philadelphia|miami|orlando|new orleans|nashville|austin|dallas|houston|denver|seattle|los angeles|san diego|las vegas|phoenix|washington dc|toronto|montreal|quebec city|vancouver|" +
    "cancun|tulum|oaxaca|guadalajara|puebla|merida|bogota|medellin|cartagena|lima|cusco|quito|santiago|mendoza|montevideo|iguazu|bariloche|rio de janeiro|sao paulo|florianopolis|salvador";
  var TOWNLIST = TOWNS.split("|");
  // The geocoder's first answer for these is, or may be, another town (Bali in India, Lagos in Nigeria; Palermo is also in Buenos Aires): they never steer.
  var SHARED = /^(?:bali|cartagena|cordoba|guadalajara|iguazu|lagos|marrakech|merida|milano|napoli|pai|palermo|quebec city|salvador|san sebastian|santiago|valencia|venezia|washington dc)$/;
  // The one town a line names, as a list like known(): ["Florence"]; null for none or several. These have no deck, so they only steer the map search.
  function townIn(raw) {
    var t = " " + norm(raw) + " ", hit = TOWNLIST.filter(function (c) { return t.indexOf(" " + c + " ") > -1; });
    return hit.length === 1 && !SHARED.test(hit[0]) ? [hit[0].replace(/(^| )[a-z]/g, function (c) { return c.toUpperCase(); })] : null;
  }
  // "Day 2: Florence", "to Florence", "Florence: Uffizi": the town stands alone; "Piazza Venezia" and "Liverpool Street" are places elsewhere.
  function townAlone(raw) {
    var t = townIn(raw), n = t && norm(t[0]);
    return !!t && raw.replace(DAYLINE, "").split(/[^\p{L}\s.'’]+|(?:^|\s)(?:to|in|and|à|a|en|em|nach|et|y|e|und)(?=\s)/iu).some(function (x) { return norm(x) === n; });
  }
  // "Florence", "## Florence", "Florence:": a line that is only a town heads the lines below it, as a deck city does.
  function townHeading(raw) { return !/^\s*(?:[-*•·+]|\d+[.)])\s/.test(raw) && TOWNLIST.indexOf(norm(raw)) > -1; }
  var decked = function (cities) { return cities && cities.filter(function (c) { return BASE.concat(MORE).indexOf(c) > -1; }); };
  // "Rome 3 days", "3 days in Rome", "Rome and Florence": the plan's own title, not a place. "Rome" alone and "Paris Las Vegas" (a hotel) stay.
  var TRIP = /^(?:\d+|an?|the|my|our|in|to|and|for|of|with|trip|trips|itinerary|plan|guide|travel|holiday|holidays|vacation|getaway|break|city|long|weekend|days?|nights?|weeks?|spring|summer|autumn|fall|winter)$/;
  var SPAN = /^[~\u2248]?\s*\d[\d.,\s\u2013-]*(?:h|hrs?|hours?|m|mins?|minutes?)\b[\s\d]*(?:m|mins?|minutes?)?$/i, CLOCK = /^\d[\d:.\s\u2013\u2014-]*(?:[ap]m)?(?:\s*(?:[\u2013\u2014-]|to)\s*\d[\d:.]*\s*(?:[ap]m)?)?$/i;
  function planTitle(raw) {
    if (DAYLINE.test(raw) || /^\W*week\s*\d/i.test(raw) || timeOf(raw) != null) return false;
    var t = " " + norm(String(raw).replace(/[,+\/\u2192\u2013\u2014-]/g, " and ")).replace(/ /g, "  ") + " ", had = t;
    BASE.concat(MORE, Object.keys(ALIAS)).map(norm).concat(TOWNLIST).sort(function (a, b) { return b.length - a.length; })
      .forEach(function (c) { t = t.split(" " + c.replace(/ /g, "  ") + " ").join(" "); });
    var rest = t.trim().split(/\s+/);
    return t !== had && rest[0] !== "" && rest.every(function (w) { return TRIP.test(w); });
  }
  function mixedPlan(text) {
    var lines = String(text).split("\n"), city = "\\b(?:" + BASE.concat(MORE, Object.keys(ALIAS)).join("|") + ")\\b", town = "\\b(?:" + TOWNS + ")\\b";
    for (var i = 0; i < lines.length; i++) {
      if (/^\s*(?:[-*\u2022]|\d+[.)])\s|\b(?:day|d[ií]a|jour|tag)\s*\d|\b\d{1,2}(?::\d{2}|\s*[ap]m\b)/i.test(lines[i])) return false;
      if (!known(lines[i])) continue;
      // Where the trip starts is no stop: "Flying from Dublin to Rome" is a Rome plan.
      var t = lines[i].normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(new RegExp("\\b(?:from|via)\\s+" + town, "gi"), "");
      var join = "\\s*(?:,|(?:,\\s*)?(?:&|\\+|\\/|\u2192|->|\\b(?:and|to|then)\\b))\\s*";
      return new RegExp(city + join + town + "|" + town + join + city, "i").test(t) || new RegExp("\\bfrom\\s+" + city, "i").test(t) && new RegExp(town, "i").test(t);
    }
    return false;
  }
  // Which city's card a line means: the line's own city, else its heading's (`head`), else the plan's only city. With two or
  // more to choose from, a name found in more than one matches nothing. When neither line nor heading says a city and none of
  // the first ten is named, those ten are searched too ("Cafe Paris" must not hide the Acropolis Museum), by the name as it
  // stands: dropping their city from names would send a Paris plan's "Picasso Museum" to Barcelona.
  function matchDeck(line, places, text, head) {
    var said = lineCity(line) || decked(head), scope = said || known(text), hit;
    if (!said && mixedPlan(text)) return null;
    // A place we do not know: only what the tool matched before the newer files (the first snapshot, names as they stand).
    if (said && !said.length) {
      var old = (known(text) || []).filter(isBase);
      return matchPlace(line, places.filter(function (p) { return !p._x; }), old.length ? old : null, true);
    }
    if (scope && scope.length > 1) {
      var hits = scope.map(function (c) { return matchPlace(line, places, [c]); }).filter(Boolean);
      if (hits.length > 1) return null;
      hit = hits[0] || null;
    } else hit = matchPlace(line, places, scope);
    return hit || said || !scope || scope.some(isBase) ? hit : matchPlace(line, places, BASE, true);
  }
  function deckFiles(text) {
    var named = known(text) || [];
    var files = MORE.filter(function (c) { return named.indexOf(c) > -1; }).map(function (c) { return "/data/place-status-2026-12-" + norm(c).replace(/ /g, "-") + ".json"; });
    if (!files.length || named.some(isBase)) files.unshift("/data/place-status-2026-12.json");
    return files;
  }

  // Stored hours "Mo 9 AM - 5 PM;Tu Closed;We Noon - 2:30 PM 7 PM - 10:30 PM" -> {0..6: {r: [[start, end]], text, ok}}; end past 1440 spills into the next day.
  var D2 = { su: 0, mo: 1, tu: 2, we: 3, th: 4, fr: 5, sa: 6 };
  var CLK = "(noon|midnight|\\d{1,2}(?::\\d{2})?\\s*[ap]m)";
  function clock(t) {
    t = t.toLowerCase();
    if (t === "noon") return 720;
    if (t === "midnight") return 0;
    var m = /(\d+)(?::(\d+))?\s*([ap]m)/.exec(t);
    return toMin(m[1], m[2], m[3]);
  }
  function parseHours(h) {
    var out = {};
    String(h || "").split(";").forEach(function (e) {
      var d = D2[e.slice(0, 2).toLowerCase()];
      if (d == null) return;
      var body = e.slice(3), r = [], m, re = new RegExp(CLK + "\\s*-\\s*" + CLK, "gi");
      if (/24 hours/i.test(body)) r = [[0, 1440]];
      else while ((m = re.exec(body))) { var a = clock(m[1]), b = clock(m[2]); r.push([a, b <= a ? b + 1440 : b]); }
      out[d] = { r: r, text: body, ok: r.length > 0 || /closed/i.test(body) };
    });
    return out;
  }
  function openAt(H, d, min) { // true, false, or null when the stored text cannot be read
    var y = H[(d + 6) % 7], t = H[d];
    if (y && y.r.some(function (r) { return r[1] > 1440 && min < r[1] - 1440; })) return true;
    if (!t || !t.ok) return null;
    return t.r.some(function (r) { return min >= r[0] && min < r[1]; });
  }
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  function fmt(min) { var h = Math.floor(min / 60) % 24; return (h % 12 || 12) + ":" + ("0" + (min % 60)).slice(-2) + (h < 12 ? " AM" : " PM"); }

  // null: nothing to check. {flag:false}: hours fit. {flag:true, kind, reason}: one line for the page.
  function checkStop(stop, place) {
    if (place.c) return { flag: true, kind: "closed", reason: "Reported closed in the deck." };
    var H = parseHours(place.h), wd = stop.weekday, min = stop.min;
    if (wd == null && min == null) return null;
    if (min == null) {
      var t = H[wd];
      return t && t.ok && !t.r.length ? { flag: true, kind: "hours", reason: "Closed on " + cap(WEEK[wd]) + "s in its stored hours." } : t && t.ok ? { flag: false } : null;
    }
    var days = wd != null ? [wd] : [0, 1, 2, 3, 4, 5, 6], res = days.map(function (d) { return openAt(H, d, min); });
    if (res.indexOf(true) > -1) return { flag: false };
    if (res.indexOf(null) > -1) return null;
    return { flag: true, kind: "hours", reason: wd != null
      ? "Stored hours for " + cap(WEEK[wd]) + ": " + (H[wd] ? H[wd].text : "none") + ". You planned " + fmt(min) + "."
      : "Not open at " + fmt(min) + " on any day in its stored hours." };
  }

  // Open-Meteo knows towns and big sights, not every venue: if the full line finds nothing, retry the last comma part (usually the city).
  function queriesFor(line) {
    var parts = line.split(",").map(function (p) { return p.trim(); }).filter(Boolean);
    return parts.length > 1 ? [line, parts[parts.length - 1]] : [line];
  }

  function photonUrl(q, bias) {
    return PHOTON + encodeURIComponent(q) + (bias ? "&lat=" + bias.lat + "&lon=" + bias.lon : "");
  }
  // Photon GeoJSON -> the Open-Meteo result shape the page already reads; null when nothing was found.
  // Photon puts Recoleta cemetery in Asuncion first, also for Buenos Aires. With the trip's city known, a hit within about 200 km wins over a far first hit in another country,
  // but only one of the same kind: next to Paris, "Monaco" is a service road and "Colmar" a clothes shop.
  function fromPhoton(j, bias) {
    var all = j && j.features || [], top = all[0] && all[0].properties || {}, near = function (x) {
      var c = x && x.geometry && x.geometry.coordinates;
      return c && Math.abs(c[1] - bias.lat) < 2 && Math.abs(c[0] - bias.lon) < 2 / Math.max(0.2, Math.cos(bias.lat * Math.PI / 180));
    }, f = bias && !near(all[0]) && all.filter(function (x) {
      var pr = x.properties || {};
      return near(x) && pr.osm_value === top.osm_value && pr.country !== top.country;
    })[0] || all[0];
    if (!f || !f.geometry || !f.geometry.coordinates) return null;
    var pr = f.properties || {}, c = f.geometry.coordinates;
    return { name: pr.name || pr.city || pr.street || "", latitude: c[1], longitude: c[0],
      admin1: pr.city && pr.city !== pr.name ? pr.city : pr.state, country: pr.country };
  }

  // Deck matches per city, most first: [{city, slug, n}]; cities with no match are left out, so 0 matches gives [].
  function deckSummary(hits) {
    var by = {};
    hits.forEach(function (p) { if (p) by[p.k] = (by[p.k] || 0) + 1; });
    return Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (c) {
      return { city: c, slug: norm(c).replace(/ /g, "-"), n: by[c] };
    });
  }

  function xml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }

  // places: [{name, lat, lon, note}]. KML coordinates are lon,lat.
  function buildKml(places, title) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + xml(title || "Itinerary") + "</name>" +
      "<description>https://nomadswipe.com/itinerary-to-map.html</description>" +
      places.map(function (p) {
        return "<Placemark><name>" + xml(p.name) + "</name>" + (p.note ? "<description>" + xml(p.note) + "</description>" : "") +
          "<Point><coordinates>" + p.lon + "," + p.lat + ",0</coordinates></Point></Placemark>";
      }).join("") + "</Document></kml>\n";
  }

  // Leading = + - @ would run as a formula in Excel; prefix an apostrophe.
  function csvCell(v) {
    var s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function buildCsv(places) {
    return ["name,latitude,longitude,note"].concat(places.map(function (p) {
      return [p.name, p.lat, p.lon, p.note].map(csvCell).join(",");
    })).join("\r\n") + "\r\n";
  }

  // Bf42a2b: .ics -> {stops:[{day, line, lat?, lon?}], startWd}. Day 1 = earliest event date; flights skipped. Pure: no DOM, no network.
  // Flight numbers count in SUMMARY only: "Adelaide SA 5000" in a LOCATION is a postcode.
  var ROUTE = /\b[A-Z]{3}\s*(?:→|->|–|—|-|to)\s*[A-Z]{3}\b/, FLIGHT = /^\W*Flights?(?:\s+(?:to|from)\b|\s*:)|\bflights?\b|\b(?:[A-Z]{2}|[A-Z]\d|\d[A-Z])\s?\d{2,4}\b/;
  function parseIcs(text) {
    var evs = [], cur = null, t0 = null;
    String(text || "").replace(/\r?\n[ \t]/g, "").split(/\r?\n/).forEach(function (l) {
      if (/^BEGIN:VEVENT/i.test(l)) { cur = {}; return; }
      if (/^END:VEVENT/i.test(l)) { if (cur) evs.push(cur); cur = null; return; }
      var i = l.indexOf(":"); if (!cur || i < 1) return;
      var k = l.slice(0, i).split(";")[0].toUpperCase();
      if (/^(SUMMARY|LOCATION|GEO|DTSTART)$/.test(k)) cur[k] = l.slice(i + 1, i + 400).replace(/(?:\\n\s*)+/gi, ", ").replace(/\\([,;\\])/g, "$1").replace(/^[\s,]+|[\s,]+$/g, "");
    });
    var stops = [];
    evs.forEach(function (e) {
      var m = /^(\d{4})(\d\d)(\d\d)/.exec(e.DTSTART || ""); if (!m || !(e.SUMMARY || e.LOCATION)) return;
      if (FLIGHT.test(e.SUMMARY || "") || ROUTE.test(e.SUMMARY || "") || ROUTE.test(e.LOCATION || "")) return;
      var d = Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5, g = /^(-?\d+(?:\.\d+)?);(-?\d+(?:\.\d+)?)$/.exec(e.GEO || "");
      if (t0 === null || d < t0) t0 = d;
      stops.push({ d: d, line: g ? (e.SUMMARY || e.LOCATION) : (e.LOCATION || e.SUMMARY), lat: g ? +g[1] : undefined, lon: g ? +g[2] : undefined });
    });
    stops.forEach(function (s) { s.day = s.d - t0 + 1; delete s.d; });
    stops.sort(function (a, b) { return a.day - b.day; });
    return { stops: stops, startWd: t0 === null ? null : new Date(t0 * 864e5).getUTCDay() };
  }

  // Stops -> the text for the box, plus coordinates keyed by the name run() will read back from that text.
  // Calendar prefixes ("Check-in: ") go first: the line reader keeps only what stands before a colon.
  function icsText(stops) {
    var day = 0, out = [], preset = {};
    stops.forEach(function (s) {
      var name = s.line.replace(/^\s*(?:check[- ]?(?:in|out)|pick[- ]?up|drop[- ]?off|dinner|lunch|breakfast|brunch|drinks|tour|visit|hotel|stay|restaurant|reservation|booking|activity)\s*(?::|\s[-–—]\s)\s*/i, "");
      // Each part of an address is cleaned alone, or a bracket or "Pl. " in the first part would cut off the town.
      var parts = name.replace(/(^|[\s,(])([A-ZÀ-Þ][a-zß-ÿ]{0,3})\.\s+(?=\S)/g, "$1$2 ").replace(/\([^)]*\)/g, " ").split(/\s*,\s*/)
        .map(function (p, i) { return i ? p.split(/\s[-–—]\s|:|\(|\.\s/)[0].trim() : splitLines("- " + p)[0]; }).filter(Boolean);
      // The line reader skips lines over 80 characters: drop the street, keep the name and the town.
      while (parts.length > 2 && parts.join(", ").length > 80) parts.splice(1, 1);
      name = parts.join(", ");
      var read = splitLines("- " + name)[0];
      if (read !== name) { name = "The " + name; read = splitLines("- " + name)[0]; } // "Tour d'Argent" would lose "Tour"; a leading "the" stops that
      if (!read) return;
      if (s.day !== day) { day = s.day; out.push("Day " + day); }
      out.push("- " + name);
      if (s.lat !== undefined) preset[read] = { latitude: s.lat, longitude: s.lon };
    });
    return { text: out.join("\n"), preset: preset };
  }

  // #text=<encoded places> prefills the box (the "Send places" browser add-on); a hash never reaches the server.
  // The page's head script moves #text= out of the address into history.state.
  function openedHash(l, h) { return l.hash || (h && h.state && h.state.hash) || ""; }
  function hashParam(h, k) { return new URLSearchParams(String(h).replace(/^#/, "")).get(k) || ""; }
  function textFromHash(h) { return hashParam(h, "text"); }
  // #pins=lat,lon;;lat,lon (map_places): one slot per line of #text. Anyone can write a link, so only plain in-range numbers count.
  function pinsFromHash(h) {
    var pins = hashParam(h, "pins").split(";"), out = Object.create(null);
    textFromHash(h).slice(0, TEXT_MAX).split("\n").forEach(function (l, i) {
      var m = /^(-?\d{1,3}(?:\.\d{1,8})?),(-?\d{1,3}(?:\.\d{1,8})?)$/.exec(pins[i] || ""), k = l.trim();
      if (m && k && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) out[k] = { latitude: +m[1], longitude: +m[2] };
    });
    return out;
  }
  // #city=<town> comes with the map_places MCP tool: a name that lacks the town is looked up in it, then the town itself.
  function queriesIn(line, city) {
    var plain = function (s) { return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.\s]+/g, " ").trim(); };
    var p = plain(line), town = plain(String(city || "").split(",")[0]);
    return !town || p.split(",").map(plain).indexOf(town) > -1 || p.slice(-town.length - 1) === " " + town ? queriesFor(line) : [line + ", " + city, city];
  }

  // The link that opens this same list on another device (#send-map). URLSearchParams matches hashParam.
  // Both links pass /go so phone opens are counted (qr / copy). The list stays in the hash: it never reaches a server, and the 302 keeps it.
  // The shared link is tagged inside ?to= (go.js redirects to that value and drops the rest of the query); the QR stays short.
  var SITE = "https://nomadswipe.com/go/app/", TO = "/itinerary-to-map?to=/itinerary-to-map.html#", TEXT_MAX = 4000, QR_MAX = 1200; // above this a phone camera struggles with the QR
  function mapLink(names, city, pins) {
    var list = names.map(function (n) { return String(n || "").replace(/\s+/g, " ").trim(); }).filter(Boolean).slice(0, MAX_LINES);
    while (list.join("\n").length > TEXT_MAX) list.pop(); // the opening page reads no more than this
    var q = { text: list.join("\n") };
    if (city) q.city = city;
    var at = list.map(function (n) { var p = pins && pins[n]; return p ? p.latitude + "," + p.longitude : ""; });
    if (at.join("")) q.pins = at.join(";");
    var hash = String(new URLSearchParams(q)), url = SITE + "copy" + TO.replace("#", "?utm_source=share_sheet#") + hash, qrUrl = SITE + "qr" + TO + hash;
    return { url: url, qrUrl: qrUrl, qr: qrUrl.length <= QR_MAX, n: list.length };
  }

  var api = { pinsFromHash: pinsFromHash, mapLink: mapLink, parseIcs: parseIcs, icsText: icsText, textFromHash: textFromHash, hashParam: hashParam, openedHash: openedHash, queriesIn: queriesIn, splitLines: splitLines, parseStops: parseStops, parseHours: parseHours, matchPlace: matchPlace, citiesIn: citiesIn, checkStop: checkStop,
    queriesFor: queriesFor, buildKml: buildKml, buildCsv: buildCsv, photonUrl: photonUrl, fromPhoton: fromPhoton, deckSummary: deckSummary, deckFiles: deckFiles, matchDeck: matchDeck, MAX_LINES: MAX_LINES };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  var $ = function (id) { return document.getElementById(id); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var linkHash = openedHash(location, typeof history === "undefined" ? null : history);
  var found = [], map, layer, snaps = {}, linked = [], preset = {}, fromLink; // preset: line -> {latitude, longitude} from .ics GEO or the link's pins, skips the geocoder
  var pinOf = function (l) { return Object.prototype.hasOwnProperty.call(preset, l) ? preset[l] : null; };
  var SRC = "Source: NomadSwipe deck, hours as of ";

  // Each snapshot file is fetched once; a failure only turns the reality check off for its cities.
  function loadDeck(files) {
    return Promise.all(files.map(function (url) {
      return snaps[url] = snaps[url] || fetch(url).then(function (r) { if (!r.ok) throw 0; return r.json(); })
        .then(function (d) { d.places.forEach(function (p) { p._d = d.as_of; p._x = url !== "/data/place-status-2026-12.json"; }); return d.places; }).catch(function () { return []; });
    })).then(function (parts) { var all = [].concat.apply([], parts); return all.length ? { places: all } : null; });
  }

  function meteo(q) {
    return fetch(GEO + encodeURIComponent(q)).then(function (r) {
      if (!r.ok) throw new Error("The geocoding service answered " + r.status + ". Try again in a minute.");
      return r.json();
    }).then(function (j) { return j.results && j.results[0]; });
  }
  // Photon first (one retry on 503, it sheds load), Open-Meteo when Photon fails or finds nothing. Answers are cached per browser.
  async function lookup(q, bias) {
    var key = "nsgeo:" + (bias ? bias.lat + "," + bias.lon + ":" : "") + q, hit;
    try { hit = JSON.parse(localStorage.getItem(key)); if (hit) return hit; } catch (e) {}
    for (var t = 0; t < 2 && !hit; t++) {
      try {
        if (t) await sleep(1500);
        var r = await fetch(photonUrl(q, bias));
        if (r.status === 503) continue;
        hit = r.ok ? fromPhoton(await r.json(), bias) : null;
        break;
      } catch (e) { break; }
    }
    hit = hit || await meteo(q);
    try { if (hit) localStorage.setItem(key, JSON.stringify(hit)); } catch (e) {}
    return hit;
  }

  // One card per city with deck matches: "6 of your 9 places are in our Lisbon deck", opening the app (Play, App Store or /get by device).
  function deckCards(hits, total) {
    var box = $("deck-cards");
    if (!box) return;
    box.innerHTML = "";
    deckSummary(hits).slice(0, 3).forEach(function (c) {
      var p = document.createElement("p"), a = document.createElement("a");
      p.className = "deck-card";
      p.textContent = c.n + " of your " + total + " places are in our " + c.city + " deck. ";
      var d = window.nsListDest ? nsListDest.destFor(c.city) : ""; // only cities the app knows get ?d=
      a.href = "/go/app/deckcard/itinerary-to-map-" + c.slug + (d ? "?d=" + d : ""); // go.js puts it in the Play referrer, the app opens that deck
      a.rel = "nofollow";
      a.textContent = "Swipe them in NomadSwipe";
      p.appendChild(a);
      box.appendChild(p);
    });
    box.hidden = !box.children.length;
  }

  function download(name, mime, body) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: mime }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  // Google Maps and Apple Maps links for a placed stop, the device's own first (static/ns/stop-maps.js).
  // Built with DOM methods: stop names are user input.
  function mapLinks(p) {
    var box = document.createElement("span"), m = window.nsStopMaps;
    box.className = "maps";
    if (!m) return box;
    var at = { lat: p.lat, lng: p.lon }, links = [["Google Maps", m.googleUrl(at)], ["Apple Maps", m.appleUrl(at)]];
    if (m.appleFirst(navigator.userAgent)) links.reverse();
    links.forEach(function (l) {
      if (!l[1]) return;
      var a = document.createElement("a");
      a.href = l[1]; a.textContent = l[0]; a.target = "_blank"; a.rel = "noopener";
      box.appendChild(a);
    });
    return box;
  }

  function popup(p) {
    var box = document.createElement("div"), name = document.createElement("span");
    name.textContent = p.name;
    box.appendChild(name); box.appendChild(mapLinks(p));
    return box;
  }

  function draw() {
    if (!window.L) return;
    if (!map) {
      map = L.map("map");
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
      layer = L.featureGroup().addTo(map);
    }
    layer.clearLayers();
    found.forEach(function (p) { L.marker([p.lat, p.lon], { title: p.name, alt: p.name }).bindPopup(popup(p)).addTo(layer); });
    if (found.length) map.fitBounds(layer.getBounds().pad(0.2), { maxZoom: 12 });
    else map.setView([20, 0], 2);
    map.invalidateSize();
  }

  // The link lives only in the QR pixels, the clipboard and the share sheet: names never reach the address bar or an event.
  function sendMap(city, town, pins) {
    var box = $("send-map");
    if (!box) return;
    box.hidden = !found.length;
    if (!found.length) return;
    var link = mapLink(found.map(function (p) { return p.name; }), city, pins), ua = navigator.userAgent;
    var phone = /Android|iPhone|iPad|iPod|Mobile/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
    var share = phone && !!navigator.share, qrBox = $("send-qr"), btn = $("send-copy"), note = $("send-note");
    qrBox.textContent = "";
    if (!phone && link.qr && typeof qrcode !== "undefined") {
      var qr = qrcode(0, "L"), img = document.createElement("img");
      qr.addData(link.qrUrl); qr.make();
      img.src = qr.createDataURL(4, 16); img.alt = "QR code that opens this map on your phone";
      qrBox.appendChild(img);
    }
    var said = (phone ? "The link opens the same places." : qrBox.firstChild ? "Scan with your phone's camera, or copy the link." : "Copy the link and send it to your phone.")
      + (link.n < found.length ? " The link holds the first " + link.n + " places." : "");
    note.textContent = said;
    var what = link.n + (link.n === 1 ? " place" : " places") + (town ? " in " + town : "") + " on one map";
    // share_tap as in share.js, only once the share or copy went through; gtag is consent.js's (the embed has none).
    var sent = function (method) { if (window.gtag) window.gtag("event", "share_tap", { page_type: "map", method: method, transport_type: "beacon" }); };
    btn.textContent = share ? "Share link" : "Copy link";
    btn.onclick = function () {
      if (share) return void navigator.share({ text: what, url: link.url }).then(function () { sent("native"); }, function () {});
      var manual = function () { window.prompt("Copy this link", link.url); };
      if (!navigator.clipboard) return manual();
      navigator.clipboard.writeText(link.url).then(function () { note.textContent = "Link copied. " + said; sent("copy"); }, manual);
    };
  }

  async function run() {
    var status = $("status"), list = $("results"), go = $("go");
    var sd = $("start-day").value, stops = parseStops($("text").value, MAX_LINES, sd === "" ? null : +sd, preset);
    var lines = stops.map(function (x) { return x.name; }), flagged = 0;
    // The link's city counts while any line of the link is still in the box; after that the box is the user's own list.
    var kept = $("text").value.split("\n").some(function (l) { return l.trim() && linked.indexOf(l) > -1; });
    var own = $("text").value.split("\n").every(function (l) { return !l.trim() || linked.indexOf(l) > -1; });
    var city = kept ? hashParam(linkHash, "city").replace(/\s+/g, " ").trim().slice(0, 80) : "", all = $("text").value + "\n" + city;
    var files = deckFiles(all), snap = await loadDeck(files), cities = snap ? citiesIn(all, snap.places) : null, hits = [], placed = [], bias = null;
    var dest = window.nsListDest && nsListDest.tag(all); // Play links carry the city the list names (nsdest)
    list.innerHTML = ""; found = [];
    $("exports").hidden = true; $("fix").hidden = true;
    sendMap();
    if (!lines.length) { status.textContent = "Paste some text with place names first."; return; }
    go.disabled = true;
    if ($("deck-cards")) $("deck-cards").hidden = true;
    // The first snapshot is large: after a new-city plan it is fetched only if a line without a city of its own is still unmatched.
    var first = "/data/place-status-2026-12.json";
    if (snap && files.indexOf(first) < 0 && stops.some(function (x) { var said = lineCity(x.name) || decked(x.city); return said ? !said.length : !matchPlace(x.name, snap.places, cities); })) snap = await loadDeck(files.concat(first));
    try {
      if (cities && !lines.every(pinOf)) { var bc = await meteo(cities[0]).catch(function () { return null; }); if (bc) bias = { lat: bc.latitude.toFixed(2), lon: bc.longitude.toFixed(2) }; }
      // A stop under "Day 2: Florence" is looked up around Florence, not around the plan's first city.
      var near = {}, around = async function (c) {
        if (!near[c]) { var t = await meteo(c).catch(function () { return null; }); near[c] = t ? { lat: t.latitude.toFixed(2), lon: t.longitude.toFixed(2) } : bias; }
        return near[c];
      };
      for (var i = 0; i < lines.length; i++) {
        status.textContent = "Looking up " + (i + 1) + " of " + lines.length + ": " + lines[i];
        var qs = queriesIn(lines[i], city), hit = pinOf(lines[i]), approx = false, own1 = stops[i].city;
        var here = !hit && !city && own1 && own1.length === 1 && !lineCity(lines[i]) ? await around(own1[0]) : bias;
        for (var k = 0; k < qs.length && !hit; k++) {
          if (k || i) await sleep(1000); // Photon asks for at most 1 request a second
          hit = await lookup(qs[k], here); approx = k > 0;
        }
        var li = document.createElement("li");
        if (hit) {
          var where = [hit.admin1, hit.country].filter(Boolean).join(", ");
          var note = approx ? "Approximate: placed at " + hit.name + (where ? ", " + where : "") : where;
          found.push({ name: lines[i], lat: hit.latitude, lon: hit.longitude, note: note });
          li.textContent = lines[i] + " → " + (hit.name || hit.latitude.toFixed(5) + ", " + hit.longitude.toFixed(5)) + (where ? ", " + where : "") + (approx ? " (approximate)" : "");
        } else li.textContent = lines[i] + " → not found";
        if (hit) li.appendChild(mapLinks(found[found.length - 1]));
        var deckHit = snap && matchDeck(lines[i], snap.places, all, stops[i].city), chk = deckHit && checkStop(stops[i], deckHit);
        hits.push(deckHit);
        if (hit) placed.push(deckHit);
        if (chk) {
          var fl = document.createElement("span");
          fl.className = "flag";
          fl.innerHTML = "<strong></strong> <span></span><small></small>";
          fl.firstChild.textContent = chk.flag ? "Check this stop:" : "Hours fit:";
          fl.children[1].textContent = "matched \"" + deckHit.n + "\" (" + deckHit.k + ")" + (chk.flag ? ". " + chk.reason : " in the deck.");
          fl.lastChild.textContent = SRC + deckHit._d;
          li.appendChild(fl);
          if (chk.flag) flagged++;
        }
        list.appendChild(li);
      }
      status.textContent = found.length + " of " + lines.length + " lines placed on the map." + (lines.length >= MAX_LINES ? " Only the first " + MAX_LINES + " lines are used." : "");
      if (flagged) status.textContent += " " + flagged + " stop" + (flagged > 1 ? "s" : "") + " to check against stored opening hours.";
      $("fix").hidden = !flagged;
      $("exports").hidden = !found.length;
      if (window.nsListDest && !dest && hits.some(Boolean)) nsListDest.tag(deckSummary(hits)[0].city); // no city in the text: the one most places belong to
      deckCards(hits, lines.length);
      draw();
      // Only the city these lookups used, so the other device asks the same questions. Stops with their own coordinates get no link: it carries names only.
      // The share text's town: the link's while the list is only the link's own lines, else the one deck city that the text names and most placed stops are in.
      // The link's town is free text that goes into the visitor's message, so only a short plain name counts (no comma, dot, slash or digit).
      var in1 = deckSummary(placed), town = own && /^[\p{L}\p{M}'’ ()-]{1,30}$/u.test(city) ? city : (cities && in1.length === 1 && cities.indexOf(in1[0].city) > -1 && in1[0].n * 2 > found.length ? in1[0].city : "");
      // .ics coordinates come from a private calendar: no link. Pins that came in a link may travel on in one.
      if (preset === fromLink || !lines.some(pinOf)) sendMap(city, town, preset === fromLink ? preset : null);
    } catch (e) {
      status.textContent = e.message || "Lookup failed. Check your connection and try again.";
    }
    go.disabled = false;
  }

  // Pins that already have coordinates (My Maps, Saved Places) are placed as they are: no lookup, no deck check.
  function showPins(pins, from) {
    var list = $("results");
    found = pins;
    list.innerHTML = "";
    found.forEach(function (p) {
      var li = document.createElement("li");
      li.textContent = p.name + " → " + p.lat.toFixed(5) + ", " + p.lon.toFixed(5);
      li.appendChild(mapLinks(p));
      list.appendChild(li);
    });
    $("status").textContent = found.length + " pins from " + from + " placed with their own coordinates.";
    $("fix").hidden = true;
    if ($("deck-cards")) $("deck-cards").hidden = true;
    $("exports").hidden = !found.length;
    draw();
    if ($("send-map")) $("send-map").hidden = true; // a link holds names, not these coordinates
  }

  async function importFile(f) {
    $("status").textContent = "Reading " + f.name + "...";
    try {
      var pins = await placesFromFile(f); // takeout-import.js; null for a file that is not KML, KMZ or Saved Places
      if (pins) showPins(pins, f.name);
      else $("status").textContent = "Pick a My Maps KML or KMZ export, or a Takeout Saved Places.json file.";
    } catch (e) {
      $("status").textContent = "Could not read " + f.name + ": " + e.message;
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      $("go").onclick = run;
      // An edited or cleared box makes the link stale; Show on map builds the new one.
      var stale = function () { if ($("send-map")) $("send-map").hidden = true; };
      $("text").oninput = stale;
      if ($("ics")) $("ics").onchange = function () { // the embed shows its picker for ?preset=tripit only
        var f = this.files[0]; if (!f) return;
        f.text().then(function (t) { // parsed in the browser, nothing is uploaded
          var r = parseIcs(t), out = icsText(r.stops); preset = out.preset; linked = [];
          $("text").value = out.text; stale();
          if (r.startWd !== null) $("start-day").value = r.startWd;
          $("status").textContent = out.text ? r.stops.length + " events read from the file (flights skipped). Press Show on map." : "No events with a date and a place found in that file.";
        });
      };
      var pre = textFromHash(linkHash);
      if (pre) { preset = fromLink = pinsFromHash(linkHash); $("text").value = pre.slice(0, TEXT_MAX); linked = $("text").value.split("\n"); run(); }
      draw();
      $("kml").onclick = function () { download("itinerary.kml", "application/vnd.google-earth.kml+xml", buildKml(found)); };
      $("csv").onclick = function () { download("itinerary.csv", "text/csv", buildCsv(found)); };
      if ($("file")) { // full page only; the embed has no file input
        $("file").onchange = function () { if (this.files[0]) importFile(this.files[0]); };
        $("drop").ondragover = function (e) { e.preventDefault(); };
        $("drop").ondrop = function (e) { e.preventDefault(); if (e.dataTransfer.files[0]) importFile(e.dataTransfer.files[0]); };
        // Pins sent by import-google-maps-list.html through sessionStorage (same tab, same origin); read once.
        var kept = sessionStorage.getItem("nsPins");
        if (kept) { sessionStorage.removeItem("nsPins"); showPins(JSON.parse(kept), "the import page"); }
      }
    });
  }
})();
