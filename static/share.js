/* Share button (#share or [data-share]): the result's first line plus the page link. Native share sheet when present, else copy the link and flash a "Link copied" state. Fires share_tap {method: native|copy} through gtag when it exists (consent.js defines it on every page that loads it). */
(function (root) {
  function shareUrl(href) { var u = new URL(href); if (!/^#city-[a-z0-9-]+$/.test(u.hash)) u.hash = ""; u.searchParams.set("utm_source", "share_sheet"); return u.toString(); }
  // The result's first line, without notes, errors and placeholders. A tool sets data-share-line where that line would carry dates or say too little.
  function line(doc, btn) {
    var own = btn.getAttribute("data-share-line");
    if (own) return own;
    var el = doc.querySelector && doc.querySelector("#result p:not(.meta):not(.err):not(.hint), #result li");
    return (el && el.textContent.replace(/\s+/g, " ").trim()) || btn.getAttribute("data-share-text") || "";
  }
  var SHARED = { en: "A shared result. Change the details to check yours.", es: "Un resultado compartido. Cambia los datos para ver el tuyo.",
    pt: "Um resultado compartilhado. Mude os dados para ver o seu.", id: "Hasil yang dibagikan. Ubah datanya untuk melihat hasil Anda." };
  // The link brings something of the sender's: a query key that is not tracking, or the #city- that shareUrl keeps.
  function hasInputs(search, hash) {
    return /^#city-[a-z0-9-]+$/.test(hash || "") || Array.from(new URLSearchParams(search).keys()).some(function (k) { return !/^(utm_.*|fbclid|gclid)$/.test(k); });
  }
  // Read before the tool script rewrites the address, so share.js loads first on every tool page.
  function greet(env) {
    var doc = env.document, result = doc.getElementById("result");
    if (!result || !/[?&]utm_source=share_sheet(&|$)/.test(env.location.search)) return;
    // Passport and day-count drop their dates from the address in the head, before this runs: the navigation entry keeps the link as opened.
    var nav = env.performance && env.performance.getEntriesByType("navigation")[0];
    if (!hasInputs(nav && /^https?:/.test(nav.name) ? new URL(nav.name).search : env.location.search, env.location.hash)) return;
    var p = doc.createElement("p");
    p.id = "shared"; p.className = "meta"; p.setAttribute("role", "status");
    p.textContent = SHARED[(doc.documentElement.lang || "en").slice(0, 2)] || SHARED.en;
    result.parentNode.insertBefore(p, result);
  }
  // tool_result, once per page: the output changed to a real answer after the visitor used the tool (never the default render).
  // Output is #result, else [data-result]. Every message that is not an answer carries data-no-result (class err also styles real verdicts).
  function finished(env) {
    var doc = env.document, result = doc.getElementById("result") || (doc.querySelector && doc.querySelector("[data-result]")), used = false;
    if (!result || !env.MutationObserver) return;
    function use(e) {
      var t = e.target;
      // a Copy or Share button inside the result is not a new answer; neither is the consent box or the share button
      if (e.isTrusted === false || result.contains(t) || (t.closest && t.closest(".ns-consent, #share, [data-share]"))) return;
      if (e.type !== "click" || (t.closest && t.closest("button, [role=button]"))) used = true; // focusing a field is no use: an edit sends input or change
    }
    ["input", "change", "click"].forEach(function (t) { doc.addEventListener(t, use, true); });
    // shortcut: a field edited but not submitted while a default list still loads counts it, fix if tool_result outruns real use
    var seen = new env.MutationObserver(function (records) {
      if (records && records.every(function (r) { var n = r.target.closest ? r.target : r.target.parentNode; return n && n.closest("button, #share-status"); })) return; // "Link copied" on a button in the output
      if (!used || !result.textContent.trim() || result.querySelector("[data-no-result]")) return;
      seen.disconnect();
      if (typeof env.gtag === "function") try { env.gtag("event", "tool_result", { page_type: "tool", transport_type: "beacon" }); } catch (e) {}
    });
    seen.observe(result, { childList: true, subtree: true, characterData: true });
  }
  function share(env, btn) {
    // data-share-url: the result's link where the tool keeps it out of the address bar (day-count).
    var url = shareUrl(btn.getAttribute("data-share-url") || env.location.href), nav = env.navigator, own = btn.nsText; // nsText: a whole plain-text list built by the page, its link included
    var ev = function (method) { if (typeof env.gtag === "function") try { env.gtag("event", "share_tap", { page_type: btn.getAttribute("data-page-type") || "trip", method: method, transport_type: "beacon" }); } catch (e) {} };
    if (!own && typeof nav.share === "function") { // own text (btn.nsText) is always copied
      ev("native");
      return Promise.resolve(nav.share({ title: env.document.title, text: line(env.document, btn), url: url })).catch(function (e) { if (!e || e.name !== "AbortError") return copy(); }); // cancel is not an error; other rejections fall back to copy
    }
    return copy();
    function copy() {
    ev("copy");
    var label = btn.querySelector("span") || btn, old = label.textContent;
    return Promise.resolve(nav.clipboard && nav.clipboard.writeText(own || url)).then(function () {
      var msg = btn.getAttribute("data-copied") || "Link copied", live = env.document.getElementById && env.document.getElementById("share-status");
      label.textContent = msg; if (live) live.textContent = msg; // live region: screen readers announce the copy
      env.setTimeout(function () { label.textContent = old; if (live) live.textContent = ""; }, 2000);
    }).catch(function () {});
    }
  }
  if (root.document) {
    greet(root);
    finished(root);
    // Delegated: some tools render their share button with the result.
    root.document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("#share, [data-share]");
      if (b) share(root, b);
    });
  }
  if (typeof module !== "undefined") module.exports = { share: share, shareUrl: shareUrl, greet: greet, finished: finished };
})(typeof window !== "undefined" ? window : {});
