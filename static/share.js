/* Share button: native share sheet when present, else copy the link and flash a "Link copied" state. Fires share_tap {method: native|copy} through gtag when it exists (consent.js defines it on every page that loads it). */
(function (root) {
  function shareUrl(href) { var u = new URL(href); u.hash = ""; u.searchParams.set("utm_source", "share_sheet"); return u.toString(); }
  function share(env, btn) {
    var url = shareUrl(env.location.href), nav = env.navigator;
    var ev = function (method) { if (typeof env.gtag === "function") try { env.gtag("event", "share_tap", { page_type: btn.getAttribute("data-page-type") || "trip", method: method, transport_type: "beacon" }); } catch (e) {} };
    if (typeof nav.share === "function") {
      ev("native");
      return Promise.resolve(nav.share({ title: env.document.title, text: btn.getAttribute("data-share-text") || "", url: url })).catch(function (e) { if (!e || e.name !== "AbortError") return copy(); }); // cancel is not an error; other rejections fall back to copy
    }
    return copy();
    function copy() {
    ev("copy");
    var label = btn.querySelector("span") || btn, old = label.textContent;
    return Promise.resolve(nav.clipboard && nav.clipboard.writeText(url)).then(function () {
      var msg = btn.getAttribute("data-copied") || "Link copied", live = env.document.getElementById && env.document.getElementById("share-status");
      label.textContent = msg; if (live) live.textContent = msg; // live region: screen readers announce the copy
      env.setTimeout(function () { label.textContent = old; if (live) live.textContent = ""; }, 2000);
    }).catch(function () {});
    }
  }
  if (root.document) {
    var b = root.document.getElementById("share");
    if (b) b.addEventListener("click", function () { share(root, b); });
  }
  if (typeof module !== "undefined") module.exports = { share: share, shareUrl: shareUrl };
})(typeof window !== "undefined" ? window : {});
