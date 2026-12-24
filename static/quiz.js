/* City quiz: pure mapping (pickCity) plus a small DOM layer. Plain JS, no deps. */
(function () {
  var PLAY = "/go/app/inline/which-city-fits-you"; // go.js picks Play or the App Store by device

  // Place data: NomadSwipe sights within 10 km of the city centre, rated 4.0+ with 100+ reviews (query run 2026-12-07).
  var CITIES = {
    porto: {
      name: "Porto",
      line: "Bridges over the Douro, port-wine cellars and a slower daily rhythm.",
      sample: "41 sights in our place data, 30 with stored opening hours.",
      places: [
        { name: "Luís I Bridge", kind: "bridge", rating: 4.6 },
        { name: "Sandeman Porto", kind: "tourist attraction", rating: 4.9 },
        { name: "Palácio da Bolsa", kind: "historical landmark", rating: 4.3 }
      ]
    },
    barcelona: {
      name: "Barcelona",
      line: "Modernista architecture, big city parks and a faster, late-night pace.",
      sample: "28 sights in our place data, 19 with stored opening hours.",
      places: [
        { name: "La Pedrera - Casa Milà", kind: "historical landmark", rating: 4.4 },
        { name: "Ciutadella Park", kind: "park", rating: 4.5 },
        { name: "Museu Nacional d'Art de Catalunya", kind: "art museum", rating: 4.6 }
      ]
    }
  };

  var QUESTIONS = [
    { id: "budget", text: "What is your budget?", options: [
      { v: "value", label: "Keep it affordable", city: "porto" },
      { v: "splurge", label: "Happy to spend more", city: "barcelona" }] },
    { id: "climate", text: "Which weather do you want?", options: [
      { v: "mild", label: "Mild, cooler evenings", city: "porto" },
      { v: "hot", label: "Hot summer days", city: "barcelona" }] },
    { id: "pace", text: "What pace suits you?", options: [
      { v: "slow", label: "Slow mornings, long lunches", city: "porto" },
      { v: "fast", label: "Packed days, late nights", city: "barcelona" }] },
    { id: "interest", text: "What draws you most?", options: [
      { v: "river", label: "Wine, river views and old bridges", city: "porto" },
      { v: "art", label: "Architecture, parks and art museums", city: "barcelona" }] }
  ];

  // One point per answer. A tie goes to the interest answer, the strongest signal.
  function pickCity(answers) {
    var score = { porto: 0, barcelona: 0 }, tie = null;
    for (var i = 0; i < QUESTIONS.length; i++) {
      var q = QUESTIONS[i], picked = null;
      for (var j = 0; j < q.options.length; j++) {
        if (q.options[j].v === answers[q.id]) picked = q.options[j];
      }
      if (!picked) return null;
      score[picked.city] += 1;
      if (q.id === "interest") tie = picked.city;
    }
    if (score.porto === score.barcelona) return tie;
    return score.porto > score.barcelona ? "porto" : "barcelona";
  }

  // Share card (Beee7d3), same canvas pattern as the Schengen result card. A shared link has to work from any host, the embed included.
  var SHARE_URL = "https://nomadswipe.com/alternatives/which-city-fits-you.html?utm_source=quiz-share";
  // nsdest= opens that city on the app's first launch (lib/tripShareLinks.ts parseInstallDest).
  function sharePlay(key) {
    return "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&referrer=" + encodeURIComponent("nsdest=" + key + "&utm_source=quiz-share&utm_medium=share&utm_campaign=quiz");
  }
  function shareText(key) {
    return "My city quiz result: " + CITIES[key].name + ". Which city fits you? " + SHARE_URL + "\nNomadSwipe on Google Play: " + sharePlay(key);
  }

  // makeQr is the vendored qrcode-generator (the Play link, scannable from the picture); without it the card has no QR.
  function drawCard(canvas, key, makeQr) {
    var city = CITIES[key];
    canvas.width = 1200; canvas.height = 630;
    var c = canvas.getContext("2d"), serif = "Newsreader, Georgia, serif", sans = "Inter, system-ui, sans-serif";
    c.fillStyle = "#00456B"; c.fillRect(0, 0, 1200, 630);
    c.fillStyle = "#B82845"; c.fillRect(0, 0, 16, 630);
    c.textBaseline = "alphabetic"; c.textAlign = "left";
    c.fillStyle = "#F5F3EF"; c.font = "600 34px " + sans; c.fillText("WHICH CITY FITS YOU? MY RESULT", 80, 96);
    c.font = "700 210px " + serif; c.fillText(city.name, 72, 290);
    c.font = "400 34px " + sans;
    var y = 370, row = "";
    city.line.split(" ").forEach(function (word) {
      if (row && c.measureText(row + " " + word).width > 740) { c.fillText(row, 80, y); y += 46; row = word; }
      else row = row ? row + " " + word : word;
    });
    c.fillText(row, 80, y);
    c.font = "400 28px " + sans;
    city.places.forEach(function (p, i) { c.fillText(p.name, 80, 472 + i * 38); });
    c.font = "600 30px " + sans; c.fillText("nomadswipe.com", 80, 600);
    if (makeQr) {
      var qr = makeQr(0, "M");
      qr.addData(sharePlay(key));
      qr.make();
      var n = qr.getModuleCount(), cell = Math.floor(240 / n), size = n * cell, x0 = 1120 - size, y0 = 540 - size;
      c.fillStyle = "#fff"; c.fillRect(x0 - 16, y0 - 16, size + 32, size + 32);
      c.fillStyle = "#000";
      for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (qr.isDark(r, k)) c.fillRect(x0 + k * cell, y0 + r * cell, cell, cell);
      c.fillStyle = "#F5F3EF"; c.font = "600 24px " + sans; c.textAlign = "right"; c.fillText("Get it on Google Play", 1136, 600); c.textAlign = "left";
    }
    return canvas;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { pickCity: pickCity, CITIES: CITIES, QUESTIONS: QUESTIONS, PLAY: PLAY, SHARE_URL: SHARE_URL, sharePlay: sharePlay, shareText: shareText, drawCard: drawCard };
    return;
  }

  var root = document.getElementById("quiz");
  if (!root) return;
  var answers = {}, started = false;

  function track(name, params) {
    try { if (typeof window.gtag === "function") window.gtag("event", name, params || {}); } catch (e) {}
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function restart() {
    answers = {};
    started = false;
    render(true);
  }

  // Loaded when the result shows, not on tap: the share sheet only opens straight from a tap.
  var qrAsked = false;
  function loadQr() {
    if (qrAsked) return;
    qrAsked = true;
    var s = document.createElement("script");
    s.src = "/static/vendor/qrcode-generator-2.0.4.js";
    document.head.appendChild(s);
  }

  // Native share sheet with the PNG where the browser can send files, else save the PNG and copy the text with both links.
  function shareCard(btn, key) {
    var ready = document.fonts && document.fonts.load ? Promise.all([document.fonts.load("700 100px Newsreader"), document.fonts.load("600 30px Inter")]).catch(function () {}) : Promise.resolve();
    ready.then(function () {
      var canvas = drawCard(document.createElement("canvas"), key, window.qrcode);
      canvas.toBlob(function (blob) {
        if (!blob) return;
        var file = new File([blob], "my-city-" + key + ".png", { type: "image/png" }), text = shareText(key);
        function save() {
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
          track("quiz_share", { city: key, method: "download" });
          btn.textContent = "Image saved";
          if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { btn.textContent = "Image saved, link copied"; }).catch(function () {});
        }
        if (!(navigator.canShare && navigator.canShare({ files: [file] }))) return save();
        navigator.share({ files: [file], title: "Which city fits you?", text: text })
          .then(function () { track("quiz_share", { city: key, method: "sheet" }); })
          .catch(function (e) { if (!e || e.name !== "AbortError") save(); }); // AbortError: the reader closed the sheet
      }, "image/png");
    });
  }

  // focus: the root was replaced on click, so move focus to the new first answer or the result heading.
  function render(focus) {
    root.textContent = "";
    var step = 0;
    while (step < QUESTIONS.length && answers[QUESTIONS[step].id]) step++;

    if (step < QUESTIONS.length) {
      var q = QUESTIONS[step], first = null;
      root.appendChild(el("p", "progress", "Question " + (step + 1) + " of " + QUESTIONS.length));
      var fs = el("fieldset", "q");
      fs.appendChild(el("legend", null, q.text));
      q.options.forEach(function (o) {
        var b = el("button", "opt", o.label);
        b.type = "button";
        b.addEventListener("click", function () {
          if (!started) { started = true; track("quiz_start"); }
          answers[q.id] = o.v;
          var city = Object.keys(answers).length === QUESTIONS.length ? pickCity(answers) : null;
          if (city) track("quiz_done", { city: city });
          render(true);
        });
        fs.appendChild(b);
        if (!first) first = b;
      });
      root.appendChild(fs);
      if (focus) first.focus();
      return;
    }

    var key = pickCity(answers), c = CITIES[key];
    var h = el("h2", null, "Your city: " + c.name);
    h.setAttribute("tabindex", "-1");
    root.appendChild(h);
    root.appendChild(el("p", "line", c.line));
    root.appendChild(el("p", "sample", c.sample));
    var ul = el("ul", "places");
    c.places.forEach(function (p) {
      ul.appendChild(el("li", null, p.name + " (" + p.kind + ", rated " + p.rating.toFixed(1) + ")"));
    });
    root.appendChild(ul);
    var play = el("a", "play", "Get NomadSwipe");
    var go = root.getAttribute("data-go"); // the iframe embed: stores refuse to load inside a frame, so open a new tab
    play.href = (go || PLAY) + "?d=" + key;
    if (go) { play.target = "_blank"; play.rel = "noopener"; }
    play.addEventListener("click", function () { track("play_click", { city: key, quiz: "city_quiz", inapp: window.nsInApp ? window.nsInApp(navigator.userAgent) : "none" }); });
    root.appendChild(play);
    if (!go) { // not in the embed: partners give it 520px and the button does not fit (Bf0657a)
      loadQr();
      var share = el("button", "opt", "Share this result");
      share.type = "button";
      share.addEventListener("click", function () { shareCard(share, key); });
      root.appendChild(share);
    }
    var again = el("button", "opt", "Start over");
    again.type = "button";
    again.addEventListener("click", restart);
    root.appendChild(again);
    if (focus) h.focus();
  }

  render();
})();
