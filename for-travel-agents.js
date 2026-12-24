// Travel-advisor city links (B5ff2ae): city + optional client tag -> counted /go/app/agent/<slug> link carrying src=travel-agent. Runs in the browser only.
(function () {
  "use strict";
  var BASE = "https://nomadswipe.com/go/app/agent/";
  // Matches go.js SLUG /^[a-z0-9-]{1,80}$/: anything else falls back to an uncounted Play link.
  function slugify(s) {
    return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function agentSlug(city, tag) {
    return [slugify(city), slugify(tag)].filter(Boolean).join("-").slice(0, 80).replace(/-+$/, "");
  }
  function agentLink(city, tag) {
    var s = agentSlug(city, tag);
    return s ? BASE + s + "?src=travel-agent&utm_source=travel-agent&utm_medium=referral&utm_campaign=" + s : "";
  }
  // The form's link. ?d=<city slug>: go.js puts it in the Play referrer as nsdest=, so the app opens that city after install.
  // shortcut: the static table in for-travel-agents.html still lists agentLink() without d=, fold this into agentLink when the table is updated.
  // The deck city as the app spells it (Lisboa -> lisbon); "" for a town it does not know or would mix up (Valencia), so the link stays plain.
  var deck = typeof module !== "undefined" ? require("./static/ns/dest.js").slug : function (c) { return window.NSDest ? window.NSDest.slug(c) : ""; };
  function cityLink(city, tag) {
    var link = agentLink(city, tag), d = deck(city);
    return link && d ? link + "&d=" + d : link;
  }
  if (typeof module !== "undefined") { module.exports = { slugify: slugify, agentSlug: agentSlug, agentLink: agentLink, cityLink: cityLink, BASE: BASE }; return; }

  var $ = function (id) { return document.getElementById(id); };
  var data = null;
  function load() {
    return fetch("/data/host-card-places.json").then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { data = d.cities; return data; });
  }
  load().then(function (cities) {
    var sel = $("ta-city");
    Object.keys(cities).forEach(function (c) { var o = document.createElement("option"); o.value = o.textContent = c; sel.appendChild(o); });
    var other = document.createElement("option"); other.value = ""; other.textContent = "My city is not listed"; sel.appendChild(other);
    sel.disabled = false; $("ta-go").disabled = false;
  }, function () { $("ta-err").textContent = "The city list did not load. Reload the page to try again."; });

  $("ta-city").addEventListener("change", function () { $("ta-other").hidden = this.value !== ""; });
  $("ta-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var city = $("ta-city").value || $("ta-other-city").value.trim();
    var link = cityLink(city, $("ta-tag").value);
    if (!slugify(city)) { $("ta-err").textContent = "Pick a city, or type it with at least one letter."; $("ta-out").hidden = true; return; }
    $("ta-err").textContent = "";
    $("ta-link").value = link;
    var places = (data && data[city]) || [], ol = $("ta-places"); ol.textContent = "";
    places.forEach(function (p) { var li = document.createElement("li"); li.textContent = p; ol.appendChild(li); });
    $("ta-places-h").hidden = ol.hidden = !places.length;
    $("ta-out").hidden = false;
  });
  $("ta-copy").addEventListener("click", function () {
    var btn = this, v = $("ta-link").value;
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(
      function () { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy"; }, 1500); },
      function () { $("ta-link").select(); });
  });
})();
