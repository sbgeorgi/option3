/* City page swipe preview (Ba1d8b2): the first five places the page already lists (ol.stops), as swipeable cards, then a Play button.
   Read-only: no sign-in, no network calls, no storage. Fills <section data-ns-swipe hidden>; without JS the section stays hidden.
   The Play link is a plain play.google.com link, so cta.js counts the tap as play_click (placement = its utm_medium, city-preview). */
(function () {
  var N = 5, PLAY = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&utm_medium=city-preview&referrer=utm_source%3Dnomadswipe.com%26utm_content%3Dcity-preview";
  // position 0..N-1 are cards, N is the Play card; moves clamp at both ends
  function step(i, d) { return Math.max(0, Math.min(N, i + d)); }
  // first N places: bold name + the sentence that follows, links flattened to text
  function cardsFrom(doc) {
    return [].slice.call(doc.querySelectorAll("ol.stops li")).slice(0, N).map(function (li) {
      var b = li.querySelector("strong"), name = b ? b.textContent.trim() : "", all = li.textContent.replace(/\s+/g, " ").trim();
      return { name: name, text: all.slice(name.length).replace(/^[:\s]+/, "") };
    });
  }
  if (typeof module !== "undefined") module.exports = { step: step, cardsFrom: cardsFrom, N: N };
  var d = typeof document !== "undefined" && document, box = d && d.querySelector("[data-ns-swipe]");
  if (!box) return;
  var cards = cardsFrom(d);
  if (cards.length < N) return;
  var st = d.createElement("style");
  st.textContent = ".ns-sp{margin:24px 0;padding:16px;border:1px solid var(--line,#DDD7CC);border-radius:16px;background:var(--white,#fff);font-family:var(--sans,system-ui,sans-serif)}.ns-sp h2{margin:0 0 4px;font-size:20px}.ns-sp__sub{margin:0 0 12px;color:var(--sub,#625E56);font-size:14px}"
    + ".ns-sp__stage{overflow:hidden;touch-action:pan-y;border-radius:12px;outline-offset:3px}.ns-sp__track{display:flex;transition:transform .25s ease}.ns-sp__card{flex:0 0 100%;box-sizing:border-box;min-height:200px;padding:20px;background:var(--paper,#F5F3EF);display:flex;flex-direction:column;justify-content:center;gap:8px}"
    + ".ns-sp__card b{font:600 20px/1.25 var(--serif,Georgia,serif)}.ns-sp__card p{margin:0;font-size:15px;line-height:1.45}.ns-sp__card small{color:var(--sub,#625E56)}"
    + ".ns-sp__bar{display:flex;align-items:center;justify-content:space-between;margin-top:10px}.ns-sp__bar button{min-width:44px;min-height:44px;border:1px solid var(--line,#DDD7CC);border-radius:999px;background:var(--white,#fff);color:var(--ink,#20201E);font-size:18px;cursor:pointer}.ns-sp__bar button:disabled{opacity:.35;cursor:default}.ns-sp__pos{font-size:14px;color:var(--sub,#625E56)}"
    + ".ns-sp .btn{margin:4px 0 0;align-self:flex-start}@media (prefers-reduced-motion:reduce){.ns-sp__track{transition:none}}";
  d.head.appendChild(st);
  var cardHtml = cards.map(function (c, k) {
    return '<div class="ns-sp__card" role="group" aria-roledescription="slide" aria-label="Place ' + (k + 1) + ' of ' + N + '"><small>Place ' + (k + 1) + " of " + N + "</small><b></b><p></p></div>";
  }).join("") + '<div class="ns-sp__card" role="group" aria-roledescription="slide" aria-label="Open in the app"><b>Keep swiping in the app</b><p>Swipe real places in this city, keep the ones you like and see them on one map.</p><a class="btn" href="' + PLAY + '">Play: get NomadSwipe on Google Play</a></div>';
  box.innerHTML = '<h2>Swipe a preview of this city</h2><p class="ns-sp__sub">Five of the places from this guide. Swipe, or use the arrow keys.</p>'
    + '<div class="ns-sp__stage" tabindex="0" role="region" aria-roledescription="carousel" aria-label="Five place preview"><div class="ns-sp__track">' + cardHtml + "</div></div>"
    + '<div class="ns-sp__bar"><button type="button" aria-label="Previous place">&#8249;</button><span class="ns-sp__pos" role="status" aria-live="polite"></span><button type="button" aria-label="Next place">&#8250;</button></div>';
  var cs = box.querySelectorAll(".ns-sp__card");
  cards.forEach(function (c, k) { cs[k].querySelector("b").textContent = c.name; cs[k].querySelector("p").textContent = c.text; });
  var track = box.querySelector(".ns-sp__track"), stage = box.querySelector(".ns-sp__stage"), pos = box.querySelector(".ns-sp__pos"), bs = box.querySelectorAll(".ns-sp__bar button"), i = 0;
  function show(n) {
    i = n; track.style.transform = "translateX(-" + 100 * i + "%)";
    pos.textContent = i < N ? "Place " + (i + 1) + " of " + N : "Done";
    bs[0].disabled = i === 0; bs[1].disabled = i === N;
    [].forEach.call(cs, function (c, k) { var on = k === i; c.setAttribute("aria-hidden", on ? "false" : "true"); [].forEach.call(c.querySelectorAll("a"), function (a) { a.tabIndex = on ? 0 : -1; }); });
  }
  bs[0].addEventListener("click", function () { show(step(i, -1)); });
  bs[1].addEventListener("click", function () { show(step(i, 1)); });
  stage.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight") { show(step(i, 1)); e.preventDefault(); } else if (e.key === "ArrowLeft") { show(step(i, -1)); e.preventDefault(); }
  });
  var x0 = null;
  stage.addEventListener("pointerdown", function (e) { x0 = e.clientX; });
  stage.addEventListener("pointerup", function (e) {
    if (x0 === null) return;
    var dx = e.clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) show(step(i, dx < 0 ? 1 : -1));
  });
  stage.addEventListener("pointercancel", function () { x0 = null; });
  show(0);
  box.hidden = false;
})();
