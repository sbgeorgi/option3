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

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      var sel = document.getElementById("country"), card = document.getElementById("card"),
        copy = document.getElementById("copy"), printBtn = document.getElementById("print"), status = document.getElementById("status");
      var data = null, current = null;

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
      }

      function copyText() {
        var text = current.name + "\n" + lines(current).map(function (r) { return r[0] + ": " + r[1]; }).join("\n") +
          "\nSource: nomadswipe.com/country-card.html";
        if (!navigator.clipboard) { status.textContent = "Copy is not supported here. Select the text instead."; return; }
        navigator.clipboard.writeText(text).then(
          function () { status.textContent = "Copied."; },
          function () { status.textContent = "Copy failed. Select the text instead."; }
        );
      }

      copy.addEventListener("click", copyText);
      printBtn.addEventListener("click", function () { window.print(); });
      sel.addEventListener("change", render);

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
        sel.value = data.US ? "US" : sel.options[0].value;
        render();
      }).catch(function () {
        card.textContent = "The country list did not load. Reload the page to try again.";
      });
    });
  }
})();
