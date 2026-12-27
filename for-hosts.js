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
      lead: "Swipe real places in {c}, keep the ones you like and see them on one map.", scan: "Scan to swipe the {c} deck", scanPick: "Scan to get the app, then pick {c}", app: "In the app",
      free: "Free in the NomadSwipe app, on Android and iPhone", alt: "QR code that opens {u}",
      ios: "On iPhone: tap “Pick a city”, then {c}. Already in a trip? Tap its name at the top, “New trip”, then “Start new trip”." },
    es: { lang: "es", hi: "Te damos la bienvenida", hiAt: "{n} te da la bienvenida", title: "12 lugares para probar en {c}", tips: "Mis favoritos: ______________________________",
      lead: "Desliza lugares reales de {c}, guarda los que te gusten y míralos en un mapa.", scan: "Escanea y desliza los lugares de {c}", scanPick: "Escanea para abrir la app y elige {c}", app: "En la app",
      free: "Gratis en la app NomadSwipe, para Android y iPhone", alt: "Código QR que abre {u}",
      ios: "En iPhone: toca “Elegir una ciudad” y elige {c}. ¿Ya hay un viaje abierto? Toca su nombre arriba y luego “Nuevo viaje” dos veces." },
    pt: { lang: "pt-BR", hi: "Boas-vindas", hiAt: "{n} te dá as boas-vindas", title: "12 lugares para conhecer em {c}", tips: "Meus favoritos: ______________________________",
      lead: "Deslize por lugares reais em {c}, guarde os que gostar e veja todos num mapa.", scan: "Escaneie e deslize pelos lugares de {c}", scanPick: "Escaneie para abrir o app e escolha {c}", app: "No app",
      free: "Grátis no app NomadSwipe, para Android e iPhone", alt: "Código QR que abre {u}",
      ios: "No iPhone: toque em “Escolher uma cidade” e escolha {c}. Já há uma viagem aberta? Toque no nome dela no topo, em “Nova viagem” e em “Começar nova viagem”." }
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
    if (!deck(city)) t = Object.assign({}, t, { scan: t.scanPick, ios: t.ios.replace(/^[^:]+/, t.app) }); // the link cannot open this city: every phone picks it by hand (B8d54ea)
    var vals = { n: name, c: i >= 0 && NAMES.hasOwnProperty(city) ? NAMES[city][i] : city, u: link };
    var art = out.lang === "pt-BR" && PT_ARTICLE.hasOwnProperty(city) && PT_ARTICLE[city];
    ["hi", "hiAt", "title", "tips", "lead", "scan", "free", "alt", "ios"].forEach(function (k) {
      var line = art ? t[k].replace("em {c}", "n" + art + " {c}").replace("de {c}", "d" + art + " {c}") : t[k];
      out[k] = line.replace(/\{([ncu])\}/g, function (_, v) { return vals[v]; }); // a function, so "$&" in a name stays text
    });
    return out;
  }
  // What a host sends before the guest arrives: the card's own lines in its language, then the card's link.
  // hc-ios: the App Store drops ?d=, so an iPhone guest picks the city by hand (labels of iOS 1.0.2). Remove once the iPhone app opens the card's city.
  function guestMessage(t, name, link) { return (name ? t.hiAt : t.hi) + ". " + t.lead + " " + t.free + ".\n" + link + "\n" + t.ios; }
  // The same card in a digital guidebook (Airbnb, Touch Stay): an optional tip, never a condition of the stay. Counted apart from the QR card.
  var TIP = { en: "Optional tip: ", es: "Un consejo opcional: ", "pt-BR": "Uma dica opcional: " };
  function guidebookText(t, link) { return TIP[t.lang] + t.lead.charAt(0).toLowerCase() + t.lead.slice(1) + " " + t.free + ".\n" + link.replace(BASE, BASE.replace("/host/", "/guidebook/")) + "\n" + t.ios; }
  // Scan-to-join Wi-Fi code (B0f4be6): \ ; , : and " are escaped; no password means an open network.
  var WIFI = { en: ["Scan to join the Wi-Fi", "Network: ", "Password: "], es: ["Escanea para conectarte al Wi-Fi", "Red: ", "Contraseña: "], "pt-BR": ["Escaneie para entrar no Wi-Fi", "Rede: ", "Senha: "] };
  function wifiCode(ssid, pass) {
    function esc(s) { return s.replace(/([\\;,:"])/g, "\\$1"); }
    return "WIFI:T:" + (pass ? "WPA" : "nopass") + ";S:" + esc(ssid) + ";" + (pass ? "P:" + esc(pass) + ";" : "") + ";";
  }
  // "Remind me in 2 weeks" (Ba4fdbf): a calendar file made on this page. Its link redraws the card and shows its opens; Wi-Fi fields never go in it.
  // Floating local time, 10:00, alert at the start. Same shape as reminderIcs in the app's WebDeck.tsx.
  function checkUrl(city, name, lang) { return "https://nomadswipe.com/for-hosts.html?" + new URLSearchParams({ city: city, name: name, lang: lang, check: "1" }); }
  function reminderIcs(url, now) {
    function two(n) { return (n < 10 ? "0" : "") + n; }
    function esc(s) { return s.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n"); }
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14), day = "" + d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate());
    var stamp = now.toISOString().replace(/[-:]|\.\d+/g, ""), title = "See how often your NomadSwipe card was opened";
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NomadSwipe//Guest card//EN", "BEGIN:VEVENT", "UID:" + stamp + "-card@nomadswipe.com", "DTSTAMP:" + stamp,
      "DTSTART:" + day + "T100000", "DTEND:" + day + "T101500", "SUMMARY:" + title, "DESCRIPTION:" + esc("Open your card and its number of opens:\n" + url), "URL:" + url,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + title, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""]
      .map(function (l) { return l.replace(/.{70}(?=.)/g, "$&\r\n "); }).join("\r\n"); // ASCII only (the URL is encoded), so 70 characters are 70 bytes
  }
  // ?city=&name= opens a finished card. Both only ever reach the page as text; a city outside the list fills the "not listed" field.
  function fromQuery(search, cities) {
    var q = new URLSearchParams(search);
    function cut(k, n) { return Array.from((q.get(k) || "").replace(/\s+/g, " ").trim()).slice(0, n).join(""); }
    var check = q.get("check") === "1", typed = cut("city", 60), s = slugify(typed), d = !check && deck(typed); // a reminder must redraw the printed card: "Lisboa" keeps its own link, never Lisbon's
    var city = (s && cities.filter(function (c) { return slugify(c) === s || (d && deck(c) === d); })[0]) || "";
    return { city: city, other: city ? "" : typed, name: cut("name", 40), lang: TEXT.hasOwnProperty(q.get("lang")) ? q.get("lang") : "" };
  }
  if (typeof module !== "undefined") { module.exports = { checkUrl: checkUrl, reminderIcs: reminderIcs, fromQuery: fromQuery, slugify: slugify, hostSlug: hostSlug, hostLink: hostLink, cardText: cardText, langFor: langFor, guestMessage: guestMessage, guidebookText: guidebookText, wifiCode: wifiCode, BASE: BASE }; return; }

  var $ = function (id) { return document.getElementById(id); };
  // The last one made here comes back on the next visit (B212f85). With storage blocked or broken the form just starts empty.
  var KEY = "ns_partner_for-hosts";
  function recall() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function remember(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function showOpens() { $("tc-form").dispatchEvent(new Event("submit", { cancelable: true })); }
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
    sel.options[0].textContent = "Choose a city"; // B88bd5c: the hidden first option kept saying "Loading cities"
    sel.disabled = false; $("hc-go").disabled = false;
    var q = fromQuery(location.search, Object.keys(cities));
    if (q.name) $("hc-name").value = q.name;
    if (q.lang) { $("hc-lang").value = q.lang; langPicked = true; } // the pt and es venue pages ask for their own language (B2a69c7)
    if (q.other) { sel.selectedIndex = sel.options.length - 1; sel.dispatchEvent(new Event("change")); $("hc-other-city").value = q.other; }
    var check = new URLSearchParams(location.search).get("check") === "1" && slugify(q.city || q.other);
    if (q.city) { sel.value = q.city; sel.dispatchEvent(new Event("change")); }
    var last = recall();
    if (q.city || check) { $("hc-go").click(); remember(last); $("hc-out").scrollIntoView(); } // a card opened from a link never replaces the saved one
    if (check) { // from the calendar reminder: the card's opens, asked for once
      showOpens(); $("tc-form").scrollIntoView();
    }
    var typed = $("hc-name").value;
    if (q.city || q.other || q.name || !last.city || (typed && typed !== last.name)) return; // a link that names a place, or a name typed while the list loaded, wins over the last visit
    if (cities[last.city]) sel.value = last.city; else { sel.selectedIndex = sel.options.length - 1; $("hc-other-city").value = last.city; }
    sel.dispatchEvent(new Event("change"));
    $("hc-name").value = last.name || "";
    if (!langPicked && TEXT.hasOwnProperty(last.lang)) { $("hc-lang").value = last.lang; langPicked = true; }
    $("hc-go").click(); remember(last); showOpens(); // the click saved wifi: false
    if (last.wifi) $("hc-err").textContent = "Your Wi-Fi is not saved. Type it again to put it on the card.";
  }, function () { $("hc-city").options[0].textContent = "Cities did not load"; $("hc-err").textContent = "The city list did not load. Reload the page to try again."; });

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function qrBox(text, alt) {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"]; // a Wi-Fi name may hold accents
    var qr = qrcode(0, "M"), box = el("div", "hc-qr"); qr.addData(text); qr.make();
    box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 16, alt: alt });
    return box;
  }
  function fillCard(card, t, name, link, places, wifi) {
    card.textContent = ""; card.lang = t.lang;
    card.classList.toggle("hc-long", (wifi.ssid + wifi.pass).length > 32);
    card.appendChild(el("p", "hc-kicker", name ? t.hiAt : t.hi));
    card.appendChild(el("h3", "", places.length ? t.title.replace("12", places.length) : t.title.charAt(3).toUpperCase() + t.title.slice(4))); // no list: "Places to try in", no number
    if (places.length) {
      var ol = el("ol", "hc-list"); places.forEach(function (p) { ol.appendChild(el("li", "", p)); }); card.appendChild(ol);
      card.appendChild(el("p", "hc-tips", t.tips));
    } else card.appendChild(el("p", "hc-lead", t.lead));
    var foot = el("div", "hc-foot"), scan = el("div", "hc-scan");
    foot.appendChild(qrBox(link, t.alt));
    scan.appendChild(el("strong", "", t.scan));
    scan.appendChild(el("span", "", t.free)); scan.appendChild(el("span", "hc-url", link.replace("https://", "")));
    foot.appendChild(scan);
    if (wifi.ssid) {
      var w = WIFI[t.lang], net = el("div", "hc-scan"); foot.className = "hc-foot hc-two";
      foot.appendChild(qrBox(wifiCode(wifi.ssid, wifi.pass), w[0]));
      net.appendChild(el("strong", "", w[0])); foot.appendChild(net);
      foot.appendChild(el("span", "hc-net", w[1] + wifi.ssid)); // full card width: a 63-character password must not push the card onto page 2
      if (wifi.pass) foot.appendChild(el("span", "hc-net", w[2] + wifi.pass));
    }
    card.appendChild(foot);
  }
  var remindUrl = "";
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
    var wifi = { ssid: $("hc-ssid").value.trim(), pass: $("hc-pass").value }; // stays in this page: never in the link, the messages or a request
    fillCard($("hc-card"), t, name, link, places, wifi);
    var slips = $("hc-slips"); slips.textContent = "";
    for (var i = 0; i < 4; i++) { var slip = el("div", "hc-card"); fillCard(slip, t, name, link, places.slice(0, 6), wifi); slips.appendChild(slip); }
    var msg = guestMessage(t, name, link), box2 = $("hc-msg");
    box2.value = msg; box2.lang = t.lang; box2.hidden = true; $("hc-copied").textContent = "";
    $("hc-guide").value = guidebookText(t, link); $("hc-guide").lang = t.lang; $("hc-guide").hidden = true;
    $("hc-wa").href = "https://wa.me/?text=" + encodeURIComponent(msg);
    $("hc-link").textContent = $("tc-link").value = link; $("tc-out").textContent = "";
    remember({ city: city, name: name, lang: $("hc-lang").value, wifi: !!wifi.ssid }); // that there was a Wi-Fi, never its name or password
    $("hc-nocity").hidden = !!deck(city);
    remindUrl = checkUrl(city, name, $("hc-lang").value);
    $("hc-out").hidden = false;
  });
  // One A5 card, or four slips on A4 (Bacd9b9). The page size is set per button: @page has no per-element form in every browser.
  function printer(button, four) {
    $(button).addEventListener("click", function () {
      document.body.classList.toggle("hc-4", four);
      $("hc-page").textContent = four ? "@page{size:A4;margin:0}" : "";
      window.print();
    });
  }
  printer("hc-print", false);
  printer("hc-print4", true);
  function copier(button, box) {
    $(button).addEventListener("click", function () {
      var m = $(box), said = $("hc-copied");
      function byHand() { m.hidden = false; m.focus(); m.select(); said.textContent = "Copy did not work. The text is selected below: copy it by hand."; }
      if (!navigator.clipboard) return byHand();
      navigator.clipboard.writeText(m.value).then(function () { said.textContent = "Copied."; }, byHand);
    });
  }
  $("hc-remind").addEventListener("click", function () {
    var a = document.createElement("a"), url = URL.createObjectURL(new Blob([reminderIcs(remindUrl, new Date())], { type: "text/calendar;charset=utf-8" }));
    a.href = url; a.download = "nomadswipe-card-reminder.ics"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    $("hc-copied").textContent = "Calendar file saved. Open it to add the reminder.";
  });
  copier("hc-copy", "hc-msg");
  copier("hc-copy-guide", "hc-guide");
})();
// "How is my link doing?" (B14a92b): the 28 day opens of one pasted link, from ns_slug_taps. One number, nothing else.
(function () {
  "use strict";
  // Only the last part of a /go/app/<kind>/ or /go/play/<kind>/ link is sent; anything else is refused.
  function linkSlug(s) {
    var m = /\/go\/(?:app|play)\/(?:host|guide|coliving|agent|venue|creator)\/([a-z0-9-]{1,80})(?![a-z0-9-])/.exec(String(s || "").trim().toLowerCase());
    return m ? m[1] : "";
  }
  if (typeof module !== "undefined") { module.exports.linkSlug = linkSlug; return; }
  var form = document.getElementById("tc-form"), out = document.getElementById("tc-out");
  if (!form) return;
  var key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU"; // anon key, public by design (netlify/lib/ns-count.js)
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var slug = linkSlug(document.getElementById("tc-link").value);
    if (!slug) { out.textContent = "Paste the whole link from your card. It has /go/app/ or /go/play/ in it."; return; }
    out.textContent = "Looking it up."; var note = out.firstChild; // a new card or lookup replaces this node, so a late reply never shows under another link
    return fetch("https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/ns_slug_taps", { method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ p_slug: slug }) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (n) {
        if (typeof n !== "number") throw 0;
        note.data = !n ? "Not opened yet in the last 28 days." : "Opened " + n + (n === 1 ? " time" : " times") + " in the last 28 days.";
      })
      .catch(function () { note.data = "The number did not load. Try again later."; });
  });
})();
