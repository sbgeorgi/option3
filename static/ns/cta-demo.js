/* Makes [data-ns-demo] a live deck of seven places then a store card (iPhone: App Store, Android: Play, computer: QR code and both) (deck.js, no loop). Card and button look live in cta.css; this file adds the swipe stamps and behaviour. Place facts match index.html PLACES. */
(function () {
  "use strict";
  var T = (window.NS && window.NS.t) || function (s) { return s; }; // page language, from cta.js
  var MSG = T("That is the idea. Pick any city in the app.");
  var P = [
    ["oceanario", "Oceanário de Lisboa", "Aquarium", "Lisbon", "4.5"],
    ["high-line", "The High Line", "Park", "New York", "4.5"],
    ["british-museum", "The British Museum", "Museum", "London", "4.6"],
    ["livraria-lello", "Livraria Lello", "Bookstore", "Porto", "3.8"],
    ["acropolis-museum", "Acropolis Museum", "History museum", "Athens", "4.7"],
    ["botanic-garden-sydney", "Royal Botanic Garden", "Botanical garden", "Sydney", "4.7"],
    ["malba", "MALBA", "Museum", "Buenos Aires", "4.5"]
  ].map(function (a) { return { slug: a[0], title: a[1], cat: T(a[2]), city: T(a[3]), rate: a[4] }; });
  var END = { end: true };
  P.push(END);
  var CSS = ".ns-demo .ns-demo__stage{position:relative;overflow:hidden}" +
    ".ns-demo .ns-demo__stage:focus-visible{outline:3px solid var(--ink,#20201E);outline-offset:3px}" +
    ".ns-demo .ns-demo__stage>.ns-demo__card{position:absolute;inset:0;margin:0;overflow:hidden;cursor:grab;user-select:none;transition:transform .3s ease}" +
    ".ns-demo .ns-demo__stage>.ns-demo__card[data-depth='1']{transform:translateY(4%) scale(.94)}" +
    ".ns-demo .ns-demo__card img{pointer-events:none}" +
    ".ns-demo__card::after{content:'" + T("Saved") + "';position:absolute;left:4.6cqw;top:calc(4.6cqw + 34px);display:flex;align-items:center;min-height:30px;padding:0 14px;border-radius:999px;background:var(--go,#B82845);color:#fff;font:700 14px/1 var(--cs,Inter,sans-serif);opacity:0;pointer-events:none}" +
    ".ns-demo__card[data-out=left]::after,.ns-demo__stage[data-drag=left] [data-depth='0']::after{content:'" + T("Skipped") + "';left:auto;right:4.6cqw;background:rgb(24 20 16/.78)}" +
    ".ns-demo__card[data-out]::after,.ns-demo__stage[data-drag=left] [data-depth='0']::after,.ns-demo__stage[data-drag=right] [data-depth='0']::after{opacity:1}" +
    ".ns-demo__end{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:8cqw;background:var(--i,#20201E);text-align:center}" +
    ".ns-demo__end::before{display:none}.ns-demo__end p{margin:0;font:500 clamp(17px,8cqw,24px)/1.2 var(--cd,Georgia,serif)}.ns-demo__end img{display:block;width:188px;height:56px;object-fit:contain;pointer-events:auto}" +
    ".ns-demo__end img.ns-demo__qr{width:min(96px,34cqw);height:auto;padding:6px;border-radius:8px;background:#fff}.ns-demo__two{display:flex;gap:8px;justify-content:center}.ns-demo__two img{width:auto;max-width:100%;height:36px}" +
    // the saved places (here, not in cta.css: article pages carry an inlined copy of that file)
    ".ns-demo__kept{grid-column:1/-1;margin:8px 0 0;font:400 14px/1.3 var(--cs,Inter,sans-serif);text-align:left;color:var(--i,#20201E)}.ns-demo__kept ul{margin:0;padding:0;list-style:none}.ns-demo__kept li{margin:0;padding:0}" +
    ".ns-demo__kept li a{display:block;padding:5px 0;color:inherit;text-decoration:underline}.ns-demo__kept p{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:6px 0 0;color:var(--sb,#625E56)}" +
    ".ns-demo__kept p a{display:inline-flex;align-items:center;min-height:36px;padding:0 14px;border:1px solid var(--ln,#DDD7CC);border-radius:999px;color:var(--i,#20201E);font-weight:600;text-decoration:none}" +
    ".ns-demo__kept .ns-phone{flex:0 0 100%;min-height:40px;padding:0 14px;border:0;border-radius:999px;background:var(--i,#20201E);color:var(--paper,#F5F3EF);font:600 14px/1.2 var(--cs,Inter,sans-serif);cursor:pointer}.ns-demo__kept .ns-phone:disabled{opacity:.55;cursor:progress}" +
    "@media (min-width:700px){.ns-demo__kept{width:0;min-width:100%}.ns-demo__kept p span{flex-basis:100%}}" +
    "@media (prefers-reduced-motion:reduce){.ns-demo .ns-demo__stage>.ns-demo__card{transition:none}}";

  function ev(n, p) { if (window.NS && window.NS.ev) window.NS.ev(n, p); }
  // Bfb40fb: what the reader saved, with a map link each, and a way to take the list to the phone. Nothing is stored or sent by the site.
  function el(tag, text, attrs) { var n = document.createElement(tag); if (text) n.textContent = text; for (var k in attrs) n.setAttribute(k, attrs[k]); return n; }
  function keptList(box, saved, slug) {
    var ul = el("ul"), head = T("My saved places"), body = head + ":";
    saved.forEach(function (p) {
      var map = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.title + " " + p.city), li = el("li"),
        a = el("a", p.title + ", " + p.city, { href: map, target: "_blank", rel: "noopener" });
      a.addEventListener("click", function () { ev("demo_map", { place: p.slug }); });
      li.appendChild(a); ul.appendChild(li);
      body += "\n\n" + p.title + ", " + p.city + "\n" + map;
    });
    body += "\n\nNomadSwipe: https://nomadswipe.com/go/app/keep/" + encodeURIComponent(slug);
    var row = el("p"); // data-handoff: cta.js counts the tap (handoff_click)
    row.appendChild(el("span", T("Send to myself:")));
    row.appendChild(el("a", "WhatsApp", { href: "https://wa.me/?text=" + encodeURIComponent(body), target: "_blank", rel: "noopener", "data-handoff": "keep-whatsapp" }));
    row.appendChild(el("a", T("Email"), { href: "mailto:?subject=" + encodeURIComponent(head) + "&body=" + encodeURIComponent(body), "data-handoff": "keep-email" }));
    box.textContent = ""; box.classList.remove("has-qr"); box.appendChild(ul); box.appendChild(row);
    function phone() { // the trip link button; if its script cannot load, WhatsApp and Email stay as they are
      if (window.NSDemoTrip && row.parentNode === box) row.prepend(window.NSDemoTrip(saved.map(function (p) { return p.slug; }), { open: T("Open these on my phone"), fail: T("That did not work. Use WhatsApp or Email."), scan: T("Scan with your phone") }));
    }
    if (window.NSDemoTrip) return phone();
    var js = el("script", "", { src: "/static/ns/demo-trip.js" }); js.addEventListener("load", phone); document.head.appendChild(js);
  }
  function card(p, href, slug) {
    var f = document.createElement("figure"); f.className = "ns-demo__card";
    if (p.end) {
      f.className += " ns-demo__end";
      var c = document.documentElement.classList, ios = c.contains("ns-ios"), pc = !ios && !c.contains("ns-android"), qs = slug !== "page" && /^[a-z0-9-]{1,80}$/.test(slug),
        play = '<a href="' + href + '" rel="nofollow"><img src="/static/ns/play-badge.png" width="188" height="56" alt="' + T("Get NomadSwipe on Google Play") + '"></a>',
        as = '<a href="/go/ios/demo/' + slug + '" rel="nofollow"><img src="/static/ns/app-store-badge.svg" width="168" height="56" alt="' + T("Download NomadSwipe on the App Store") + '"></a>';
      f.innerHTML = '<p>' + T("Keep swiping in the app. Every save lands on your map.") + '</p>' + (pc
        ? '<img class="ns-demo__qr" src="/static/ns/' + (qs ? "qr/" + slug : "qr-go-app") + '.svg" width="96" height="96" alt="' + T("QR code that opens NomadSwipe in Google Play on your phone") + '"><div class="ns-demo__two">' + play + as + '</div>'
        : ios ? as : play);
      return f;
    }
    var ph = "/static/ns/photos/" + p.slug; // same src/srcset/sizes as the static card, so its photo is not fetched twice
    f.innerHTML = '<img src="' + ph + '-420.webp" srcset="' + ph + '-420.webp 420w, ' + ph + '-600.webp 600w" sizes="(min-width:700px) 224px, 139px" alt="' + p.title + T(" in ") + p.city + '" decoding="async"><span class="ns-demo__cat">' + p.cat +
      '</span><figcaption><b>' + p.title + '</b><span class="ns-demo__row"><em>' + p.rate + "</em><i>" + p.city + "</i></span></figcaption>";
    return f;
  }

  function boot(root) {
    var stage = root.querySelector(".ns-demo__stage"), first = stage && stage.querySelector(".ns-demo__card"),
      ctl = root.querySelector(".ns-demo__ctl"), msg = root.querySelector(".ns-demo__msg"), ask = root.closest(".ns-ask");
    if (!first || !ctl || root.dataset.nsLive || typeof window.NSDeck !== "function") return;
    root.dataset.nsLive = "1";
    var d, saved = [], kept, swiped = 0, over = 0, started = 0, hero = ask && ask.querySelector(".ns-ask__play"),
      me = document.querySelector("script[data-slug]"),
      slug = (me && me.getAttribute("data-slug")) || "page", heroHref = hero ? hero.getAttribute("href") : "",
      href = heroHref && !/^\/go\/ios\//.test(heroHref) ? heroHref : "/go/play/demo/" + slug;
    function mine(dir) { if (d.interacted() && !swiped) { swiped = 1; ev("demo_swipe", { dir: dir }); } }
    try {
      d = window.NSDeck(stage, P, {
        visible: 2, autoMs: 2200, autoPattern: "rlr", loop: false,
        render: function (p, i) { if (i === 0 && first) { var f = first; first = null; return f; } return card(p, href, slug); },
        onTop: function (p) { if (p === END && d) { over = 1; ctl.hidden = true; d.pause(); d.auto(false); ev("demo_end", { auto: d.interacted() ? 0 : 1 }); } },
        onSave: function (p) {
          mine("keep");
          if (!d.interacted() || p.end) return;
          saved.push(p);
          if (saved.length < 2) return;
          if (!kept) { kept = el("div", "", { "class": "ns-demo__kept" }); root.appendChild(kept); }
          keptList(kept, saved, slug);
          if (saved.length === 2) { if (msg) msg.textContent = MSG; if (ask) ask.classList.add("ns-ask--done"); ev("demo_done"); over = 1; d.pause(); d.auto(false); }
        },
        onSkip: function () { mine("skip"); }
      });
    } catch (e) { stage.textContent = ""; stage.appendChild(root._fig); return; }
    stage.tabIndex = 0; stage.setAttribute("role", "group"); stage.setAttribute("aria-label", T("Swipe the places. The left and right arrow keys work too."));
    ctl.hidden = false; root.classList.add("ns-demo--live");
    ctl.addEventListener("click", function (e) { var b = e.target.closest("button[data-dir]"); if (b) d.swipe(b.dataset.dir === "keep" ? "right" : "left"); });
    if (!window.IntersectionObserver || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    new IntersectionObserver(function (es) {
      if (over || d.interacted()) return;
      if (es[es.length - 1].intersectionRatio < .5) { if (started) d.pause(); } else if (started) d.resume(); else { started = 1; d.auto(true); }
    }, { threshold: [0, .5] }).observe(stage);
  }

  function go() {
    if (!document.getElementById("ns-demo-css")) { var s = document.createElement("style"); s.id = "ns-demo-css"; s.textContent = CSS; document.head.appendChild(s); }
    [].forEach.call(document.querySelectorAll("[data-ns-demo]"), function (r) { var f = r.querySelector(".ns-demo__card"); r._fig = f && f.cloneNode(true); boot(r); });
  }
  if (window.NSDeck) go();
  else { var t = document.createElement("script"); t.src = "/static/ns/deck.js"; t.onload = go; document.head.appendChild(t); }
})();
