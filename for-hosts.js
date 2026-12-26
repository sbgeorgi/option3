// Host guest card (Bfa1753): city + place name -> printable A5 card with 12 deck places and an install QR. Runs in the browser only.
(function () {
  "use strict";
  var BASE = "https://nomadswipe.com/go/app/host/";
  // Matches go.js SLUG /^[a-z0-9-]{1,80}$/: anything else falls back to an uncounted Play link.
  function slugify(s) {
    return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function hostSlug(city, name) {
    return [slugify(city), slugify(name)].filter(Boolean).join("-").slice(0, 80).replace(/-+$/, "");
  }
  // The deck city as the app spells it (Lisboa -> lisbon); "" for a town it does not know or would mix up (Valencia), so the link stays plain.
  var deck = typeof module !== "undefined" ? require("./static/ns/dest.js").slug : function (c) { return window.NSDest ? window.NSDest.slug(c) : ""; };
  // ?d=<city slug>: go.js puts it in the Play referrer as nsdest=, so the app opens the card's city after install.
  function hostLink(city, name) {
    var d = deck(city);
    return BASE + hostSlug(city, name) + (d && "?d=" + d);
  }
  // The card is for the guest, so only the card is translated; the page stays English. {n} place name, {c} city, {u} link.
  var TEXT = {
    en: { lang: "en", hi: "Welcome", hiAt: "Welcome to {n}", title: "12 places to try in {c}", tips: "My own favourites: ______________________________",
      lead: "Swipe real places in {c}, keep the ones you like and see them on one map.", scan: "Scan to swipe the {c} deck",
      free: "Free in the NomadSwipe app, on Android and iPhone", alt: "QR code that opens {u}" },
    es: { lang: "es", hi: "Te damos la bienvenida", hiAt: "{n} te da la bienvenida", title: "12 lugares para probar en {c}", tips: "Mis favoritos: ______________________________",
      lead: "Desliza lugares reales de {c}, guarda los que te gusten y míralos en un mapa.", scan: "Escanea y desliza los lugares de {c}",
      free: "Gratis en la app NomadSwipe, para Android y iPhone", alt: "Código QR que abre {u}" },
    pt: { lang: "pt-BR", hi: "Boas-vindas", hiAt: "{n} te dá as boas-vindas", title: "12 lugares para conhecer em {c}", tips: "Meus favoritos: ______________________________",
      lead: "Deslize por lugares reais em {c}, guarde os que gostar e veja todos num mapa.", scan: "Escaneie e deslize pelos lugares de {c}",
      free: "Grátis no app NomadSwipe, para Android e iPhone", alt: "Código QR que abre {u}" }
  };
  // Cities of the list whose name differs on a Spanish or Portuguese card: [es, pt].
  var NAMES = { "Mexico City": ["Ciudad de México", "Cidade do México"], "New York City": ["Nueva York", "Nova York"], London: ["Londres", "Londres"],
    Lisbon: ["Lisboa", "Lisboa"], Athens: ["Atenas", "Atenas"], Rome: ["Roma", "Roma"], Paris: ["París", "Paris"], Tokyo: ["Tokio", "Tóquio"],
    Porto: ["Oporto", "Porto"], Madrid: ["Madrid", "Madri"] };
  var PT_ARTICLE = { "Rio de Janeiro": "o", "Mexico City": "a", Porto: "o" }; // no Rio, na Cidade do México, no Porto; other cities take em/de
  function langFor(city) {
    if (["Mexico City", "Buenos Aires", "Bogotá"].indexOf(city) >= 0) return "es";
    return ["Rio de Janeiro", "São Paulo", "Florianópolis"].indexOf(city) >= 0 ? "pt" : "en";
  }
  function cardText(lang, city, name, link) {
    var t = TEXT[lang] || TEXT.en, i = ["es", "pt"].indexOf(t.lang.slice(0, 2)), out = { lang: t.lang };
    var vals = { n: name, c: i >= 0 && NAMES.hasOwnProperty(city) ? NAMES[city][i] : city, u: link };
    var art = out.lang === "pt-BR" && PT_ARTICLE.hasOwnProperty(city) && PT_ARTICLE[city];
    ["hi", "hiAt", "title", "tips", "lead", "scan", "free", "alt"].forEach(function (k) {
      var line = art ? t[k].replace("em {c}", "n" + art + " {c}").replace("de {c}", "d" + art + " {c}") : t[k];
      out[k] = line.replace(/\{([ncu])\}/g, function (_, v) { return vals[v]; }); // a function, so "$&" in a name stays text
    });
    return out;
  }
  // What a host sends before the guest arrives: the card's own lines in its language, then the card's link.
  function guestMessage(t, name, link) { return (name ? t.hiAt : t.hi) + ". " + t.lead + " " + t.free + ".\n" + link; }
  // The same card in a digital guidebook (Airbnb, Touch Stay): an optional tip, never a condition of the stay. Counted apart from the QR card.
  var TIP = { en: "Optional tip: ", es: "Un consejo opcional: ", "pt-BR": "Uma dica opcional: " };
  function guidebookText(t, link) { return t.title + "\n" + TIP[t.lang] + t.lead.charAt(0).toLowerCase() + t.lead.slice(1) + " " + t.free + ".\n" + link.replace(BASE, BASE.replace("/host/", "/guidebook/")); }
  // ?city=&name= opens a finished card. Both only ever reach the page as text; a city outside the list fills the "not listed" field.
  function fromQuery(search, cities) {
    var q = new URLSearchParams(search);
    function cut(k, n) { return Array.from((q.get(k) || "").replace(/\s+/g, " ").trim()).slice(0, n).join(""); }
    var typed = cut("city", 60), s = slugify(typed), d = deck(typed);
    var city = (s && cities.filter(function (c) { return slugify(c) === s || (d && deck(c) === d); })[0]) || "";
    return { city: city, other: city ? "" : typed, name: cut("name", 40) };
  }
  if (typeof module !== "undefined") { module.exports = { fromQuery: fromQuery, slugify: slugify, hostSlug: hostSlug, hostLink: hostLink, cardText: cardText, langFor: langFor, guestMessage: guestMessage, guidebookText: guidebookText, BASE: BASE }; return; }

  var $ = function (id) { return document.getElementById(id); };
  var data = null;
  function load() {
    if (data) return Promise.resolve(data);
    return fetch("/data/host-card-places.json").then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { data = d.cities; return data; });
  }
  load().then(function (cities) {
    var sel = $("hc-city");
    Object.keys(cities).forEach(function (c) { var o = document.createElement("option"); o.value = o.textContent = c; sel.appendChild(o); });
    var other = document.createElement("option"); other.value = ""; other.textContent = "My city is not listed"; sel.appendChild(other);
    sel.disabled = false; $("hc-go").disabled = false;
    var q = fromQuery(location.search, Object.keys(cities));
    if (q.name) $("hc-name").value = q.name;
    if (q.other) { sel.value = ""; sel.dispatchEvent(new Event("change")); $("hc-other-city").value = q.other; }
    if (!q.city) return;
    sel.value = q.city; sel.dispatchEvent(new Event("change"));
    $("hc-go").click(); $("hc-out").scrollIntoView();
  }, function () { $("hc-err").textContent = "The city list did not load. Reload the page to try again."; });

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  var langPicked = false; // a language the host chose is never overridden by the city
  $("hc-lang").addEventListener("change", function () { langPicked = true; });
  $("hc-city").addEventListener("change", function () {
    $("hc-other").hidden = this.value !== "";
    if (!langPicked) $("hc-lang").value = langFor(this.value);
  });
  $("hc-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var city = $("hc-city").value || $("hc-other-city").value.trim();
    var name = $("hc-name").value.trim();
    if (!slugify(city)) { $("hc-err").textContent = "Pick your city, or type it with at least one letter."; return; }
    $("hc-err").textContent = "";
    var places = data[city] || [];
    var link = hostLink(city, name);
    var t = cardText($("hc-lang").value, city, name, link);
    var card = $("hc-card"); card.textContent = ""; card.lang = t.lang;
    card.appendChild(el("p", "hc-kicker", name ? t.hiAt : t.hi));
    card.appendChild(el("h3", "", t.title));
    if (places.length) {
      var ol = el("ol", "hc-list"); places.forEach(function (p) { ol.appendChild(el("li", "", p)); }); card.appendChild(ol);
      card.appendChild(el("p", "hc-tips", t.tips));
    } else card.appendChild(el("p", "hc-lead", t.lead));
    var qr = qrcode(0, "M"); qr.addData(link); qr.make();
    var foot = el("div", "hc-foot"), box = el("div", "hc-qr"); box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 16, alt: t.alt });
    foot.appendChild(box);
    var scan = el("div", "hc-scan"); scan.appendChild(el("strong", "", t.scan));
    scan.appendChild(el("span", "", t.free)); scan.appendChild(el("span", "hc-url", link.replace("https://", "")));
    foot.appendChild(scan); card.appendChild(foot);
    var msg = guestMessage(t, name, link), box2 = $("hc-msg");
    box2.value = msg; box2.lang = t.lang; box2.hidden = true; $("hc-copied").textContent = "";
    $("hc-guide").value = guidebookText(t, link); $("hc-guide").lang = t.lang; $("hc-guide").hidden = true;
    $("hc-wa").href = "https://wa.me/?text=" + encodeURIComponent(msg);
    $("hc-link").textContent = link;
    $("hc-out").hidden = false;
  });
  $("hc-print").addEventListener("click", function () { window.print(); });
  function copier(button, box) {
    $(button).addEventListener("click", function () {
      var m = $(box), said = $("hc-copied");
      function byHand() { m.hidden = false; m.focus(); m.select(); said.textContent = "Copy did not work. The text is selected below: copy it by hand."; }
      if (!navigator.clipboard) return byHand();
      navigator.clipboard.writeText(m.value).then(function () { said.textContent = "Copied."; }, byHand);
    });
  }
  copier("hc-copy", "hc-msg");
  copier("hc-copy-guide", "hc-guide");
})();
// "How is my link doing?" (B14a92b): the 28 day opens of one pasted link, from ns_slug_taps. One number, nothing else.
(function () {
  "use strict";
  // Only the last part of a /go/app/<kind>/ or /go/play/<kind>/ link is sent; anything else is refused.
  function linkSlug(s) {
    var m = /\/go\/(?:app|play)\/(?:host|guide|coliving|agent|venue)\/([a-z0-9-]{1,80})(?![a-z0-9-])/.exec(String(s || "").trim().toLowerCase());
    return m ? m[1] : "";
  }
  if (typeof module !== "undefined") { module.exports.linkSlug = linkSlug; return; }
  var form = document.getElementById("tc-form"), out = document.getElementById("tc-out");
  if (!form) return;
  var key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU"; // anon key, public by design (netlify/lib/ns-count.js)
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var slug = linkSlug(document.getElementById("tc-link").value);
    if (!slug) { out.textContent = "Paste the whole link. It has /go/app/ or /go/play/ in it."; return; }
    out.textContent = "Looking it up.";
    return fetch("https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/ns_slug_taps", { method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ p_slug: slug }) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (n) {
        if (typeof n !== "number") throw 0;
        out.textContent = "Opened " + n + (n === 1 ? " time" : " times") + " in the last 28 days.";
      })
      .catch(function () { out.textContent = "The number did not load. Try again later."; });
  });
})();
