// Find us here (B5e3cbb): an owner types city + place name, sees whether the place is in the deck, prints an A6 QR card. Browser only.
(function () {
  "use strict";
  var node = typeof module !== "undefined";
  var dest = node ? require("./static/ns/dest.js") : window.NSDest;
  // The public read-only search mcp.js already calls (sql/mcp-place-names.sql): one city, at most 20 rows. Anon key, public by design.
  var RPC = "https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/mcp_search_city_places";
  var KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU";

  var PLAIN = { "ø": "o", "ł": "l", "đ": "d", "ı": "i", "ß": "ss", "æ": "ae", "œ": "oe" };
  function fold(s) {
    return String(s || "").normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase()
      .replace(/[øłđıßæœ]/g, function (c) { return PLAIN[c]; }).replace(/['’]/g, "");
  }
  function words(s) { return fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean); }
  function without(list, skip) {
    var left = list.filter(function (w) { return skip.indexOf(w) < 0; });
    return left.length ? left : list;
  }
  function within(a, b) { return a.every(function (w) { return b.indexOf(w) >= 0; }); }
  var ARTICLES = ["the", "a", "an"];
  // Words an owner adds or drops freely. They never make a match certain: without them a place is only offered as a choice.
  var GENERIC = "and of at in on de da do das dos del la le les el los las y e cafe coffee restaurant restaurante bar pub hostel hotel guesthouse shop".split(" ");

  // sure = one place with the same words and nothing else close; anything else is for the owner to pick.
  function matchPlaces(rows, name, city) {
    var seen = new Set(), same = [], near = [];
    rows.forEach(function (r) {
      var town = String(r.city || city).split(",")[0].trim(), skip = ARTICLES.concat(words(city), words(town));
      var q = without(words(name), skip), t = without(words(r.name), skip);
      if (!q.length || !t.length) return;
      var full = q.join("") === t.join("");
      if (!full) {
        var qc = without(q, GENERIC), tc = without(t, GENERIC);
        if (!within(qc, tc) && !within(tc, qc)) return;
      }
      var key = t.join(" ") + "|" + fold(town);
      if (seen.has(key)) return;
      seen.add(key);
      (full ? same : near).push({ name: r.name, city: town });
    });
    return { list: same.concat(near).slice(0, 8), sure: same.length === 1 && !near.length };
  }

  // The server matches words accent-sensitively, so a second ask also spells each word plain and with one accent at a time.
  // shortcut: one accent per word, Latin accents only; an accent-folding search in the database would replace this.
  var ACCENTS = { a: "áãâà", e: "éêè", i: "í", o: "óôõö", u: "úü", c: "ç", n: "ñ" };
  function retryQuery(name) {
    var out = [];
    fold(name).split(/[^\p{L}\p{N}]+/u).forEach(function (w) {
      if (w.length < 3) return;
      Array.from(w).forEach(function (ch, i) {
        Array.from(ACCENTS[ch] || "").forEach(function (x) { out.push(w.slice(0, i) + x + w.slice(i + 1)); });
      });
    });
    return [name, fold(name)].concat(out.slice(0, 60)).join(" ");
  }

  function ask(city, query) {
    return fetch(RPC, { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_city: city, p_query: query, p_limit: 20 }) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (rows) { if (!Array.isArray(rows)) throw new Error("rows"); return rows; });
  }
  function find(search, city, name) {
    return search(city, name).then(function (rows) {
      var found = matchPlaces(rows, name, city);
      if (found.sure || !rows.length) return found; // no rows at all: a city the deck does not know
      return search(city, retryQuery(name)).then(function (more) { return matchPlaces(rows.concat(more), name, city); });
    });
  }

  // The venue install link of pt/estabelecimentos.html and es/locales.html (counted venue, get-venue, as-venue by go.js),
  // with the slug of submission-created.js (place + city), so the emailed link and this card count together.
  function slug(s) { return String(s).toLowerCase().normalize("NFKD").replace(/\p{M}+/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60); }
  function venueLink(name, city) {
    var id = slug(name + " " + city), path = "/go/app/venue/" + (id.length >= 3 ? id : "find-us-here");
    return "https://nomadswipe.com" + (dest ? dest.href(path, city) : path);
  }

  if (node) { module.exports = { fold: fold, matchPlaces: matchPlaces, retryQuery: retryQuery, find: find, venueLink: venueLink }; return; }

  var $ = function (id) { return document.getElementById(id); };
  var latest = 0; // an answer to an older search is dropped
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function say(text) { $("fu-status").textContent = text; }

  function showCard(place) {
    var link = venueLink(place.name, place.city), card = $("fu-card");
    var qr = qrcode(0, "M"), box = el("div", "fu-qr");
    qr.addData(link); qr.make();
    box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 16, alt: "QR code that opens " + link });
    card.replaceChildren();
    card.className = place.name.length > 34 ? "fu-card fu-long" : "fu-card";
    card.append(el("p", "fu-kicker", "Find us here"), el("h2", "", place.name), el("p", "fu-city", place.city),
      el("p", "fu-brand", "Find us on NomadSwipe"), box,
      el("p", "fu-scan", "Scan with your phone. Free app for Android and iPhone."), el("p", "fu-url", link.replace("https://", "")));
    $("fu-claim").href = "/add-place.html?" + new URLSearchParams({ place: place.name, city: place.city }) + "#claim";
    say(place.name + " is in the " + place.city + " deck. Your card is below.");
    $("fu-out").hidden = false;
  }

  function notFound(city, name) {
    $("fu-choices").replaceChildren();
    say("We could not find “" + name + "” in " + city + ". Check the spelling, or send us the place with one of these forms.");
    $("fu-miss").hidden = false;
  }

  function choose(city, name, places) {
    say("Is one of these your place? Pick it to make your card.");
    var buttons = places.map(function (p) {
      var b = el("button", "btn sec", p.name + " (" + p.city + ")");
      b.type = "button";
      b.addEventListener("click", function () { $("fu-choices").replaceChildren(); $("fu-miss").hidden = true; showCard(p); $("fu-print").focus(); }); // the pressed button is gone
      return b;
    });
    var none = el("button", "btn sec", "None of these is mine");
    none.type = "button";
    none.addEventListener("click", function () { notFound(city, name); document.querySelector("#fu-miss a").focus(); });
    buttons.forEach(function (b) { $("fu-choices").appendChild(b); });
    $("fu-choices").appendChild(none);
  }

  $("fu-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var city = $("fu-city").value.trim(), name = $("fu-name").value.trim(), mine = ++latest;
    $("fu-out").hidden = true; $("fu-miss").hidden = true; $("fu-choices").replaceChildren();
    if (fold(city).length < 2 || fold(name).length < 2) return say("Type your city and your place's name.");
    say("Looking in the " + city + " deck.");
    return find(ask, city, name).then(function (found) {
      if (mine !== latest) return;
      if (found.sure) return showCard(found.list[0]);
      if (found.list.length) return choose(city, name, found.list);
      notFound(city, name);
    }).catch(function () { if (mine === latest) say("The search did not load. Try again in a moment."); });
  });
  $("fu-print").addEventListener("click", function () { window.print(); });
  $("fu-go").disabled = false;
})();
