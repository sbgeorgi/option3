// Country card: plugs, voltage, emergency number, driving side and currency, read from data/country-basics.json.
(function () {
  var FIELDS = ["name", "plugs", "voltage", "frequency", "emergency", "driving", "currency"];

  // Each country is stored as an array in FIELDS order to keep the data file small.
  function toObject(arr) {
    var o = {};
    FIELDS.forEach(function (f, i) { o[f] = arr[i]; });
    return o;
  }

  function lines(c) {
    return [
      ["Plug types", c.plugs],
      ["Voltage", c.voltage],
      ["Frequency", c.frequency],
      ["Emergency number", c.emergency],
      ["Driving side", "Drive on the " + c.driving],
      ["Currency", c.currency]
    ];
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { toObject: toObject, lines: lines };

  // ISO code -> a city the app has a deck for (capital, or the main arrival city for TR, AU, NZ, CA, US, BR, ZA, AE, IL)
  var GATEWAY = { FR: "Paris", IT: "Rome", ES: "Madrid", PT: "Lisbon", GB: "London", DE: "Berlin", GR: "Athens", AT: "Vienna", CZ: "Prague", HU: "Budapest",
    PL: "Warsaw", NL: "Amsterdam", BE: "Brussels", IE: "Dublin", DK: "Copenhagen", SE: "Stockholm", NO: "Oslo", FI: "Helsinki", HR: "Zagreb", TR: "Istanbul",
    JP: "Tokyo", KR: "Seoul", TH: "Bangkok", VN: "Hanoi", MY: "Kuala Lumpur", SG: "Singapore", PH: "Manila", CN: "Beijing", NZ: "Auckland", MX: "Mexico City",
    AR: "Buenos Aires", BR: "Rio de Janeiro", CO: "Bogota", PE: "Lima", CA: "Toronto", US: "New York City", AU: "Sydney", ZA: "Cape Town", EG: "Cairo",
    AE: "Dubai", IL: "Tel Aviv" };

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      var sel = document.getElementById("country"), card = document.getElementById("card"),
        copy = document.getElementById("copy"), printBtn = document.getElementById("print"), status = document.getElementById("status"),
        share = document.getElementById("share");
      var data = null, current = null;

      function link() { return "https://nomadswipe.com/country-card.html?c=" + sel.value; }

      function render() {
        current = toObject(data[sel.value]);
        var dl = document.createElement("dl");
        lines(current).forEach(function (row) {
          var dt = document.createElement("dt"), dd = document.createElement("dd");
          dt.textContent = row[0];
          dd.textContent = row[1];
          dl.appendChild(dt);
          dl.appendChild(dd);
        });
        var h = document.createElement("h3");
        h.textContent = current.name;
        card.replaceChildren(h, dl);
        status.textContent = "";
        share.setAttribute("data-share-url", link());
        share.setAttribute("data-share-line", "Plug types, voltage and emergency number for " + current.name);
        // The first country in the list is not a pick: its QR stays on /get.
        window.NSResultQR && NSResultQR(new URLSearchParams(location.search).get("c") === sel.value ? link() : null);
        window.NSDest && NSDest.apply(GATEWAY[sel.value] || ""); // the app's decks are cities, so the country maps to its gateway city (nsdest)
      }

      function copyText() {
        var text = current.name + "\n" + lines(current).map(function (r) { return r[0] + ": " + r[1]; }).join("\n") +
          "\nSource: " + link() + "&utm_source=share_sheet"; // counted as a shared-link arrival, like the Share button
        if (!navigator.clipboard) { status.textContent = "Copy is not supported here. Select the text instead."; return; }
        navigator.clipboard.writeText(text).then(
          function () { status.textContent = "Copied."; },
          function () { status.textContent = "Copy failed. Select the text instead."; }
        );
      }

      copy.addEventListener("click", copyText);
      printBtn.addEventListener("click", function () { window.print(); });
      sel.addEventListener("change", function () { history.replaceState(null, "", "?c=" + sel.value); render(); });

      fetch("/data/country-basics.json").then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }).then(function (j) {
        data = j.countries;
        Object.keys(data).map(function (code) { return { code: code, name: data[code][0] }; })
          .sort(function (a, b) { return a.name.localeCompare(b.name); })
          .forEach(function (x) {
            var o = document.createElement("option");
            o.value = x.code;
            o.textContent = x.name;
            sel.appendChild(o);
          });
        var asked = new URLSearchParams(location.search).get("c"); // used only when it is a code in the list
        sel.value = Object.prototype.hasOwnProperty.call(data, asked) ? asked : data.US ? "US" : sel.options[0].value;
        render();
      }).catch(function () {
        card.innerHTML = "<span data-no-result>The country list did not load. Reload the page to try again.</span>";
      });
    });
  }
})();
