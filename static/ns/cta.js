/* NomadSwipe install asks: events, sticky bar, iPhone switch, QR row for authored .cta blocks, lazy demo loader. data-slug on the tag = page slug. */
(function () {
  var d = document, de = d.documentElement, sc = d.currentScript || d.querySelector("script[data-slug]"), slug = (sc && sc.getAttribute("data-slug")) || "";
  var PK = "com.gchertkov.SwipeNomad", q = function (s) { return d.querySelectorAll(s); };
  function ev(name, p) { p = p || {}; p.page_slug = slug; p.transport_type = "beacon"; if (typeof gtag === "function") try { gtag("event", name, p); } catch (e) {} }
  window.NS = { slug: slug, ev: ev };
  var ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) de.classList.add("ns-ios");
  d.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href*="play.google.com"],[data-handoff]');
    if (!a) return;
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
  // sticky bar: phones, after 60% of the first screen, hidden while an ask or the footer is on screen, close remembered
  var b = d.getElementById("ns-sticky");
  if (b) {
    var mq = matchMedia("(max-width:768px)"), on = false, hid = false, gone = false, base = null, t = q(".ns-ask,.ns-close,.cta,footer");
    try { gone = sessionStorage.getItem("ns-sticky-x") === "1"; } catch (x) {}
    var pad = function (v) {
      var s = d.body.style;
      if (v) { if (base === null) base = parseFloat(getComputedStyle(d.body).paddingBottom) || 0; s.paddingBottom = base + b.offsetHeight + "px"; }
      else if (base !== null) { s.paddingBottom = ""; base = null; }
    };
    var upd = function () {
      var show = !gone && mq.matches && !hid && !de.classList.contains("ns-ios") && (window.pageYOffset || de.scrollTop || 0) > 0.6 * innerHeight;
      if (show === on) { if (on) pad(true); return; }
      on = show; b.classList.toggle("on", show); pad(show);
    };
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { e.target.nsv = e.isIntersecting; });
        hid = [].some.call(t, function (n) { return n.nsv; }); upd();
      });
      [].forEach.call(t, function (n) { io.observe(n); });
    }
    addEventListener("scroll", upd, { passive: true }); addEventListener("resize", upd);
    b.querySelector(".ns-sticky__x").addEventListener("click", function () { gone = true; try { sessionStorage.setItem("ns-sticky-x", "1"); } catch (x) {} upd(); });
    upd();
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
