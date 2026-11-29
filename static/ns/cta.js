/* NomadSwipe install asks: events (play_click, home_click, handoff_click), iPhone switch, QR row for authored .cta blocks, lazy demo loader. data-slug on the tag = page slug. */
(function () {
  var d = document, de = d.documentElement, sc = d.currentScript || d.querySelector("script[data-slug]"), slug = (sc && sc.getAttribute("data-slug")) || "";
  var PK = "com.gchertkov.SwipeNomad", q = function (s) { return d.querySelectorAll(s); };
  function ev(name, p) { p = p || {}; p.page_slug = slug; p.transport_type = "beacon"; if (typeof gtag === "function") try { gtag("event", name, p); } catch (e) {} }
  window.NS = { slug: slug, ev: ev };
  var ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) de.classList.add("ns-ios");
  d.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href*="play.google.com"],[data-handoff],[data-home]');
    if (!a) return;
    if (a.getAttribute("data-home")) return ev("home_click", { placement: a.getAttribute("data-home") });
    if (a.getAttribute("data-handoff")) return ev("handoff_click", { method: a.getAttribute("data-handoff") });
    var h = a.href, own = h.indexOf(PK) > -1, m = /[?&]utm_medium=([^&]+)/.exec(h), c = /[?&]utm_campaign=([^&]+)/.exec(h);
    ev("play_click", { placement: own ? (m ? decodeURIComponent(m[1]) : "inline") : "competitor", campaign: own && c ? decodeURIComponent(c[1]) : "" });
  }, true);
  // computers: QR + email row after the button of every authored .cta block
  if (matchMedia("(min-width:900px) and (hover:hover) and (pointer:fine)").matches) {
    [].forEach.call(q(".cta"), function (b) {
      var btn = b.querySelector('a.btn[href*="' + PK + '"]');
      if (!btn || b.querySelector(".ns-desk")) return;
      var r = d.createElement("p"), ref = btn.nextElementSibling && btn.nextElementSibling.classList.contains("ns-ios") ? btn.nextElementSibling : btn;
      r.className = "ns-desk";
      r.innerHTML = '<img src="/static/ns/qr-get.svg" width="96" height="96" alt="QR code that opens nomadswipe.com/get on your phone"><span>Or scan with your phone</span> <a data-handoff="email" href="mailto:?subject=NomadSwipe%20for%20my%20phone&body=Open%20this%20on%20your%20Android%20phone%3A%20https%3A%2F%2Fnomadswipe.com%2Fget%3Fs%3Demail">Email myself the link</a>';
      ref.insertAdjacentElement("afterend", r);
    });
  }
  // demo: load the deck script once the card is near the screen
  var demo = d.querySelector("[data-ns-demo]");
  if (demo && "IntersectionObserver" in window) {
    var o = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      o.disconnect(); var s = d.createElement("script"); s.src = "/static/ns/cta-demo.js"; d.head.appendChild(s);
    }, { rootMargin: "300px" });
    o.observe(demo.querySelector(".ns-demo__stage") || demo);
  }
})();
