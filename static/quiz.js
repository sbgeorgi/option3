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

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { pickCity: pickCity, CITIES: CITIES, QUESTIONS: QUESTIONS, PLAY: PLAY };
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
    play.addEventListener("click", function () { track("play_click", { city: key, quiz: "city_quiz" }); });
    root.appendChild(play);
    var again = el("button", "opt", "Start over");
    again.type = "button";
    again.addEventListener("click", restart);
    root.appendChild(again);
    if (focus) h.focus();
  }

  render();
})();
