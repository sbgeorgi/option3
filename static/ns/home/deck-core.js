/* NSDeck: a swipe deck with drag, keyboard and button control. No dependencies, no styling of its own.
   const d = NSDeck(stage, places, {
     render(place, index) -> HTMLElement,   // the card; position:absolute inside `stage`, you style it
     onSave(place, cardEl, rect),           // right swipe; rect = card's viewport rect at release (fly-to-pin start)
     onSkip(place, cardEl),                 // left swipe
     onTop(place, index),                   // a new card became the top card (also fired once at start)
     onDrag(x)                              // -1..1 while dragging, 0 on release (also set as --drag on stage)
     loop: true                             // deal the places again when they run out
     renderEnd() -> HTMLElement             // optional: after the first real interaction each place is dealt once more, then this card stays on top
     onEnd(cardEl)                          // the end card is the top card
     destSel: "#play"                       // Play link(s) that get nsdest=<city slug> when the visitor (not attract mode) saves a card; needs /static/ns/dest.js
     app: MediaQueryList                    // while it matches, drag physics follow the phone app: 14deg per screen width, commit at 24% of it, fly-off 1.35x it, --drag = 0..1 progress to the commit point
   });
   d.swipe("right"|"left")   d.auto(true|false)  attract mode, stops for good on the first real interaction
   d.pause() / d.resume()    d.top() -> place     d.interacted() -> bool
   The stage gets data-drag="left|right|" and style --drag; cards get data-depth="0|1|2" (0 = top) and data-out="left|right". */
(function () {
  "use strict";
  window.NSDeck = function (stage, places, opts) {
    var o = Object.assign({ loop: true, visible: 3, autoMs: 2600, autoPattern: "rrlr" }, opts || {});
    var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var next = 0, cards = [], timer = 0, touched = false, paused = false, autoN = 0, busy = false, last = places.length && (places.length >= o.visible || !o.renderEnd) ? Infinity : places.length, ended = false;

    function app() { return !!(o.app && o.app.matches); }
    function deal() {
      while (cards.length < o.visible && next < last && (o.loop || next < places.length)) {
        var i = next++ % places.length, el = o.render(places[i], i);
        el._place = places[i]; el._i = i; el.style.touchAction = "pan-y"; el.setAttribute("draggable", "false");
        stage.insertBefore(el, stage.firstChild); cards.push(el);
      }
      if (o.renderEnd && next >= last && !ended && cards.length < o.visible) { ended = true; var end = o.renderEnd(); end._end = true; stage.insertBefore(end, stage.firstChild); cards.push(end); }
      cards.forEach(function (c, d) { c.dataset.depth = d; c.inert = d > 0; c.style.transform = ""; c.style.transition = ""; });
      if (cards[0] && cards[0]._end) { o.onEnd && o.onEnd(cards[0]); }
      else if (cards[0]) { bind(cards[0]); o.onTop && o.onTop(cards[0]._place, cards[0]._i); }
    }
    function setDrag(x) {
      stage.style.setProperty("--drag", x.toFixed(3)); stage.dataset.drag = x > 0.25 ? "right" : x < -0.25 ? "left" : "";
      o.onDrag && o.onDrag(x);
    }
    function leave(el, dir, vx) {
      if (busy || el._end) return; busy = true;
      var rect = el.getBoundingClientRect(), A = app(), w = A ? innerWidth * 1.35 : stage.clientWidth * 1.25 + 120, sign = dir === "right" ? 1 : -1;
      el.dataset.out = dir; cards.shift(); setDrag(0);
      if (dir === "right" && touched && o.destSel && window.NSDest) NSDest.apply(el._place.city, o.destSel); // nsdest: the app opens this city's deck after install
      if (dir === "right") o.onSave && o.onSave(el._place, el, rect); else o.onSkip && o.onSkip(el._place, el);
      var ms = still ? 1 : Math.max(220, Math.min(420, 360 - Math.abs(vx || 0) * 120));
      el.style.transition = "transform " + ms + "ms cubic-bezier(.3,.7,.3,1), opacity " + ms + "ms linear";
      el.style.transform = "translate(" + sign * w + "px," + (still ? 0 : -40) + "px) rotate(" + sign * (still ? 0 : A ? 19 : 18) + "deg)";
      el.style.opacity = "0"; el.style.pointerEvents = "none";
      setTimeout(function () { el.remove(); }, ms + 40);
      setTimeout(function () { busy = false; deal(); }, still ? 1 : 140);
    }
    function bind(el) {
      if (el._bound) return; el._bound = true;
      var x0 = 0, y0 = 0, dx = 0, t0 = 0, id = null, lastX = 0, lastT = 0, vx = 0, locked = "";
      el.addEventListener("pointerdown", function (e) {
        if (e.button > 0 || busy || el !== cards[0]) return;
        id = e.pointerId; x0 = lastX = e.clientX; y0 = e.clientY; t0 = lastT = e.timeStamp; dx = 0; vx = 0; locked = "";
        stop(); el.style.transition = "none";
      });
      el.addEventListener("pointermove", function (e) {
        if (e.pointerId !== id) return;
        dx = e.clientX - x0; var dy = e.clientY - y0;
        if (!locked) { if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return; locked = Math.abs(dx) >= Math.abs(dy) ? "x" : "y"; if (locked === "x") el.setPointerCapture(id); }
        if (locked !== "x") return;
        var dt = e.timeStamp - lastT; if (dt > 0) vx = 0.7 * vx + 0.3 * (e.clientX - lastX) / dt; lastX = e.clientX; lastT = e.timeStamp;
        var A = app(), w = A ? innerWidth : stage.clientWidth || 1, th = w * (A ? 0.24 : 0.28);
        el.style.transform = "translate(" + dx + "px," + dy * 0.25 + "px) rotate(" + (dx / w) * 14 + "deg)";
        setDrag((dx < 0 ? -1 : 1) * Math.max(0, Math.min(1, (Math.abs(dx) - 10) / (th - 10))));
      });
      function up(e) {
        if (e.pointerId !== id) return; id = null;
        var A = app(), w = A ? innerWidth : stage.clientWidth || 1;
        if (locked === "x" && (Math.abs(dx) > w * (A ? 0.24 : 0.28) || Math.abs(vx) > 0.55)) return leave(el, (Math.abs(vx) > 0.55 ? vx : dx) > 0 ? "right" : "left", vx);
        el.style.transition = "transform 320ms cubic-bezier(.2,1.4,.4,1)"; el.style.transform = ""; setDrag(0);
      }
      el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    }
    function stop() { if (!touched && o.renderEnd) last = next - cards.length + places.length; /* from here the visitor meets each place once */ touched = true; clearTimeout(timer); timer = 0; stage.dataset.auto = ""; }
    function tick() {
      timer = 0; if (touched || paused) return;
      if (!document.hidden && cards[0]) leave(cards[0], o.autoPattern[autoN++ % o.autoPattern.length] === "l" ? "left" : "right", 0);
      timer = setTimeout(tick, o.autoMs);
    }
    stage.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault(); stop(); if (cards[0]) leave(cards[0], e.key === "ArrowRight" ? "right" : "left", 0);
    });
    deal();

    return {
      swipe: function (dir) { stop(); if (cards[0]) leave(cards[0], dir === "left" ? "left" : "right", 0); },
      auto: function (on) { clearTimeout(timer); timer = 0; if (on && !touched && !still) { stage.dataset.auto = "1"; timer = setTimeout(tick, o.autoMs); } else stage.dataset.auto = ""; },
      pause: function () { paused = true; clearTimeout(timer); timer = 0; },
      resume: function () { paused = false; if (!touched && !still && stage.dataset.auto) timer = setTimeout(tick, o.autoMs); },
      top: function () { return cards[0] && cards[0]._place; },
      interacted: function () { return touched; }
    };
  };
})();
