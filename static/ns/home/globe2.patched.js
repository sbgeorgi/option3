/*!
 * NSGlobe2 (patched: instant flyTo redraws land) - interactive vector globe for the NomadSwipe landing demo.
 * Canvas 2D + d3-geo orthographic (clipAngle 90). Data: Natural Earth via world-atlas (vendor/). No framework.
 * Loads vendor/d3-array, d3-geo, topojson-client itself (nothing to add to the page). Needs http(s): it fetch()es the JSON.
 *
 * API
 *   const g = NSGlobe2(host, opts)   host = a positioned element (made position:relative if static); the engine adds a
 *                                    <canvas> and an overlay <div class="g2-pins"> sized to host, redraws on host resize.
 *   opts: {
 *     colors: {sea, land, coast, border, graticule|null, route, halo|null},   (see PRESETS)
 *     fill: 0.92,            diameter / min(host w,h) at zoom 1; may be >1 to crop like a horizon
 *     center: {lat, lon},    initial view centre
 *     shade: 0..1,           limb shading drawn on the canvas (0.6 is good)
 *     pin: (place, index) => HTMLElement,   optional; default = round photo button + label pill (see below)
 *     base: '',              path prefix for vendor/ ('' = the folder globe2.js was loaded from)
 *     labels: true           pin labels (title, city) beside the pins
 *     anchor: {x:.5, y:.5}   EXTRA: where the globe centre sits in host (fractions of w,h); y:1.1 puts it below the host = horizon crop
 *   }
 *   g.ready                  Promise, first frame drawn (110m land); the 50m countries swap in right after
 *   g.flyTo({lat,lon,zoom}, ms=1100) -> Promise   zoom 1 = whole globe at fill, up to 6 (magnification = zoom^1.35, so 4 = 6.5x). Shortest rotation, eased;
 *                            long moves zoom out then in. A newer flyTo or a drag resolves the older promise at once with FALSE (a cancelled flight); a flight that ends resolves TRUE. Callers must stop on false (PATCH v3).
 *   g.addPin(place) -> {el,index}   place = {lat,lon,title,city,photo600,slug}. Draws a route from the previous pin as a
 *                            great-circle line on the surface, animated ~700 ms (starts now: call addPin at landing time,
 *                            or hide el until then). el = the pin <button> in the overlay, positioned every frame, class
 *                            g2-behind (faded, not focusable) on the far side, z-ordered by depth; class g2-new for ~700 ms
 *                            (its .g2-ph child does a small bounce); g2-hi while highlighted.
 *   g.pins() -> [{el,place}]
 *   g.frame(ms) -> Promise   fit all pins: rotate to their spherical centroid, zoom so the visible ones fit with margin
 *   g.project(lat,lon) -> {x,y,visible}   CSS px inside host
 *   g.onPin(fn(index,place,el))   click, tap or Enter on a pin (a drag that starts on a pin does not fire it)
 *   g.highlight(index|null)
 *   g.autoRotate(degPerSec)  0 stops (also off under prefers-reduced-motion)
 *   g.interactive(true|false) pointer drag rotates with inertia (touch-action:none on the canvas); arrow keys rotate when
 *                            host is focused (host gets tabindex=0, aria-label "Your map"); no wheel zoom. Default true.
 *   g.onChange(fn(view))     after each frame where the view moved; view = {lat,lon,zoom,r (globe radius px)}
 *   g.clear()  g.destroy()
 *   g.view() -> {lat,lon,zoom,r}   EXTRA      g.bench(n=40) -> {median,jsMedian,stillMedian,p95,n,diameter}   EXTRA: ms per full redraw while moving (incl. raster / JS only) and at rest (fine detail)
 *
 * Default pin: <button class="g2-pin"> 40px round photo (32px under 600px wide), white ring, soft shadow, with a white
 * label pill (b = title, i = city) beside it (class g2-flip puts it on the left near the right edge). The button box is the
 * photo circle, so the engine centres it on the point. Custom pin elements are centred on the point the same way.
 * prefers-reduced-motion: flyTo, routes, bounce, inertia and auto-rotate are instant / off.
 *
 * PRESETS (contrast = land vs sea, WCAG ratio; printed by globe2-test.html)
 *   NSGlobe2.presets.night  dark ground:  sea #07131f  land #54768f  coast #a9c8de  border rgba(214,232,246,.30)
 *                                         graticule rgba(150,195,235,.10)  route #B82845  halo rgba(80,140,215,.34)
 *   NSGlobe2.presets.paper  light ground: sea #5b84a1  land #f7f2e7  coast #2f5169  border rgba(95,80,55,.34)
 *                                         graticule rgba(255,255,255,.16)  route #B82845  halo null
 *   route #B82845 = the app's selected-pin crimson, sampled from app-ui/app-trip-map.jpg.
 */
(function () {
  'use strict';
  var SCRIPT_DIR = (function () {
    var s = document.currentScript && document.currentScript.src;
    return s ? s.slice(0, s.lastIndexOf('/') + 1) : '';
  })();
  var PRESETS = {
    night: { sea: '#07131f', land: '#54768f', coast: '#a9c8de', border: 'rgba(214,232,246,.30)', graticule: 'rgba(150,195,235,.10)', route: '#B82845', halo: 'rgba(80,140,215,.34)' },
    paper: { sea: '#5b84a1', land: '#f7f2e7', coast: '#2f5169', border: 'rgba(95,80,55,.34)', graticule: 'rgba(255,255,255,.16)', route: '#B82845', halo: null }
  };
  var RAD = Math.PI / 180, ZMIN = 0.5, ZMAX = 6;
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var ease = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var reduced = function () { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); };

  // ---- one-time loading of vendored libs + data (shared by every globe on the page) -------------------------------
  var libs = {};
  function loadScript(src) {
    return new Promise(function (ok, bad) {
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { bad(new Error('NSGlobe2: cannot load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function loadLibs(base) {
    if (libs.p) return libs.p;
    if (window.d3 && d3.geoOrthographic && window.topojson) return (libs.p = Promise.resolve());
    var v = base + 'vendor/';
    libs.p = Promise.all([loadScript(v + 'd3-array.min.js').then(function () { return loadScript(v + 'd3-geo.min.js'); }), loadScript(v + 'topojson-client.min.js')]);
    return libs.p;
  }
  function loadJSON(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error('NSGlobe2: ' + url + ' ' + r.status); return r.json(); }); }

  var cssDone = false;
  function injectCSS() {
    if (cssDone) return; cssDone = true;
    var st = document.createElement('style'); st.id = 'g2-css';
    st.textContent =
      '.g2-host{touch-action:none;-webkit-tap-highlight-color:transparent;outline:none;user-select:none;-webkit-user-select:none}' +
      '.g2-canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab}' +
      '.g2-host.g2-drag .g2-canvas{cursor:grabbing}.g2-host.g2-still .g2-canvas{cursor:default;touch-action:auto}' +
      '.g2-pins{position:absolute;inset:0;overflow:hidden;pointer-events:none}' +
      '.g2-pin{--s:40px;position:absolute;left:0;top:0;width:var(--s);height:var(--s);margin:0;padding:0;border:0;background:none;' +
      'border-radius:50%;pointer-events:auto;cursor:pointer;touch-action:none;font:inherit;color:#111;will-change:transform;transition:opacity .22s}' +
      '@media (max-width:599px){.g2-pin{--s:32px}}' +
      '.g2-ph{position:absolute;inset:0;border-radius:50%;overflow:hidden;background:#cfd6dc;border:2.5px solid #fff;box-sizing:border-box;' +
      'box-shadow:0 0 0 2.5px #B82845,0 3px 10px rgba(58,42,20,.42);transition:transform .18s,border-color .18s}' +
      '.g2-ph img{width:100%;height:100%;object-fit:cover;display:block;-webkit-user-drag:none;pointer-events:none}' +
      '.g2-pin:hover .g2-ph,.g2-pin.g2-hi .g2-ph{transform:scale(1.14);border-color:#fff;box-shadow:0 3px 12px rgba(58,42,20,.5),0 0 0 4px #8C1932}' +
      '.g2-pin:focus-visible{outline:none}.g2-pin:focus-visible .g2-ph{box-shadow:0 0 0 2.5px #B82845,0 0 0 5px #fff}' +
      '.g2-label{position:absolute;left:calc(100% + 7px);top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:1px;' +
      'padding:4px 11px 5px 10px;border-radius:14px;background:rgba(255,255,255,.97);box-shadow:0 2px 10px rgba(0,0,0,.28);' +
      'max-width:190px;white-space:nowrap;text-align:left;pointer-events:none;line-height:1.15}' +
      '.g2-label b{font-weight:650;font-size:13px;color:#14181d;overflow:hidden;text-overflow:ellipsis}' +
      '.g2-label i{font-style:normal;font-size:11.5px;color:#5a6470;overflow:hidden;text-overflow:ellipsis}' +
      '@media (max-width:599px){.g2-label{padding:3px 9px 4px 8px;max-width:150px}.g2-label b{font-size:12px}.g2-label i{font-size:11px}}' +
      '.g2-pin.g2-flip .g2-label{left:auto;right:calc(100% + 7px)}' +
      '.g2-nolabels .g2-label{display:none}.g2-label{transition:opacity .2s}.g2-pin.g2-nolabel .g2-label{opacity:0}' +
      '.g2-pin.g2-behind{opacity:.28;pointer-events:none}.g2-pin.g2-behind .g2-label{display:none}' +
      '.g2-new .g2-ph{animation:g2pop .62s cubic-bezier(.3,1.5,.5,1)}' +
      '@keyframes g2pop{0%{transform:scale(.3)}55%{transform:scale(1.22)}100%{transform:scale(1)}}' +
      '@media (prefers-reduced-motion:reduce){.g2-new .g2-ph{animation:none}.g2-ph,.g2-pin{transition:none}}';
    document.head.appendChild(st);
  }

  function parseRGB(c) { // normalise any CSS colour through a canvas
    var x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; var s = x.fillStyle;
    if (s[0] === '#') return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), 1];
    var m = s.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1];
  }
  var rgba = function (c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (c[3] * a).toFixed(3) + ')'; };

  function NSGlobe2(host, opts) {
    opts = opts || {};
    var colors = Object.assign({}, PRESETS.night, opts.colors || {});
    var fill = opts.fill || 0.92, shade = opts.shade == null ? 0.6 : opts.shade, labels = opts.labels !== false;
    var anchor = Object.assign({ x: .5, y: .5 }, opts.anchor || {});
    var base = opts.base || SCRIPT_DIR;
    var view = { lat: clamp((opts.center || {}).lat || 20, -85, 85), lon: (opts.center || {}).lon || 0, zoom: 1 };
    var W = 0, H = 0, dpr = 1, R = 100, cx = 0, cy = 0;
    var d3g, tj, proj, projL, projF, path, sphere = { type: 'Sphere' }, grat;
    var pinsList = [], routes = [], hiIdx = null, handlers = [], changeFns = [];
    var baseCv = document.createElement('canvas'), bctx = baseCv.getContext('2d'), baseDirty = true, land110 = null, c50 = null;
    var fine = true, settleAt = 0;
    var tween = null, raf = 0, last = 0, dirty = true, destroyed = false, auto = 0, isInteractive = true;
    var drag = null, vx = 0, vy = 0, suppress = false, focused = false, firstFrame = false, moved = false;
    var col = {};

    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.classList.add('g2-host');
    var canvas = document.createElement('canvas'); canvas.className = 'g2-canvas'; canvas.setAttribute('aria-hidden', 'true');
    var ctx = canvas.getContext('2d');
    var overlay = document.createElement('div'); overlay.className = 'g2-pins' + (labels ? '' : ' g2-nolabels');
    injectCSS();
    host.appendChild(canvas); host.appendChild(overlay);
    host.setAttribute('tabindex', '0'); host.setAttribute('aria-label', 'Your map');

    function setup() {
      d3g = d3; tj = topojson;
      var mk = function () { return d3g.geoOrthographic().clipAngle(90).precision(2); };
      proj = mk(); projL = mk().precision(0); projF = d3g.geoOrthographic().clipAngle(null);
      path = d3g.geoPath(proj, ctx); grat = d3g.geoGraticule10();
    }
    function readColors() { for (var k in colors) col[k] = colors[k] ? parseRGB(colors[k]) : null; }
    readColors();

    function resize() {
      W = host.clientWidth; H = host.clientHeight; /* PATCH v3.1: layout size, not the transformed rect (an entrance scale animation mis-measured the globe by 8%) */
      if (!W || !H) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      pinsList.forEach(function (P) { P.lw = 0; }); dirty = baseDirty = true; wake();
    }
    var ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(host); else window.addEventListener('resize', resize);

    function layout(v) { // projection params for a view
      var rr = fill * Math.min(W, H) / 2 * Math.pow(v.zoom, 1.35);
      return { r: rr, x: W * anchor.x, y: H * anchor.y };
    }
    function applyProj(p, v, L) { p.scale(L.r).translate([L.x, L.y]).rotate([-v.lon, -v.lat, 0]); }

    // ---- drawing --------------------------------------------------------------------------------------------------
    // Geometry is split into small pieces with a bounding cap, so pieces off screen or on the far side are never projected;
    // detail levels (Douglas-Peucker in degrees) match the on-screen size, and the whole base layer is cached while the view rests.
    function dp(pts, tol) {
      if (pts.length < 5 || !tol) return pts;
      var keep = new Uint8Array(pts.length), st = [[0, pts.length - 1]]; keep[0] = keep[pts.length - 1] = 1;
      while (st.length) {
        var se = st.pop(), a = pts[se[0]], b = pts[se[1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), mx = 0, mi = -1;
        for (var k = se[0] + 1; k < se[1]; k++) {
          var q = pts[k], dd = L ? Math.abs(dy * (q[0] - a[0]) - dx * (q[1] - a[1])) / L : Math.hypot(q[0] - a[0], q[1] - a[1]);
          if (dd > mx) { mx = dd; mi = k; }
        }
        if (mx > tol) { keep[mi] = 1; st.push([se[0], mi], [mi, se[1]]); }
      }
      return pts.filter(function (_, k) { return keep[k]; });
    }
    function pieces(geoms, tol) { // -> [{g: Polygon|LineString, c: [lon,lat], r: radians}]
      return [].concat.apply([], geoms.map(function (g) { return pieces1(g, tol); }));
    }
    function pieces1(geom, tol) {
      var polys = geom.type === 'MultiPolygon' ? geom.coordinates : geom.type === 'Polygon' ? [geom.coordinates] : null, out = [];
      var add = function (g, ring) {
        var c = d3g.geoCentroid({ type: 'MultiPoint', coordinates: ring }), r = 0;
        for (var k = 0; k < ring.length; k++) r = Math.max(r, d3g.geoDistance(c, ring[k]));
        out.push({ g: g, c: c, r: r });
      };
      if (polys) polys.forEach(function (pc) {
        var rings = pc.map(function (rg) { var s2 = dp(rg, tol); return s2.length >= 4 ? s2 : rg; });
        add({ type: 'Polygon', coordinates: rings }, rings[0]);
      });
      else (geom.type === 'MultiLineString' ? geom.coordinates : [geom.coordinates]).forEach(function (ln) { var l2 = dp(ln, tol); if (l2.length > 1) add({ type: 'LineString', coordinates: l2 }, l2); });
      return out;
    }
    var geoms = function (f) { return (f.features || [f]).map(function (x) { return x.geometry || x; }); };
    var LODS = [.5, .3, .2, .1, .05, .025, 0], lodCache = {};
    function items(kind) { // kind 'land' | 'borders' at the level that suits the current radius (<= .55 px of error at rest, 1.6 px while the view moves)
      if (!c50) return kind === 'land' ? land110 : [];
      var want = .8 * 57.2958 / R /* PATCH v3: one tolerance moving and at rest, so coastlines do not change when the globe stops */, lv = LODS.filter(function (t) { return t <= want; })[0] || 0, key = kind + lv;
      return lodCache[key] || (lodCache[key] = pieces(c50[kind], lv));
    }
    function strokePath(list, vr) { // one Path2D of the pieces that can be seen
      var p2 = new Path2D(), c = [view.lon, view.lat], pp = d3g.geoPath(projL, p2);
      var polys = [], lines = []; // one call per kind: d3 builds its stream chain per call, so many tiny calls are slow
      list.forEach(function (it) { if (d3g.geoDistance(it.c, c) - it.r < vr) (it.g.type === 'Polygon' ? polys : lines).push(it.g.coordinates); });
      if (polys.length) pp({ type: 'MultiPolygon', coordinates: polys });
      if (lines.length) pp({ type: 'MultiLineString', coordinates: lines });
      return p2;
    }
    function renderBase() {
      var b = bctx; b.setTransform(dpr, 0, 0, dpr, 0, 0); b.clearRect(0, 0, W, H);
      var hs = colors.halo && col.halo, half = Math.hypot(W, H) / 2;
      var vr = R > half ? Math.min(Math.PI / 2, Math.asin(half / R) + .02) : Math.PI / 2; // angular radius that can reach the host rect
      path.context(b);
      if (hs) {
        var g = b.createRadialGradient(cx, cy, R * .985, cx, cy, R * 1.22);
        g.addColorStop(0, rgba(hs, 1)); g.addColorStop(1, rgba(hs, 0));
        b.fillStyle = g; b.beginPath(); b.arc(cx, cy, R * 1.23, 0, 6.2832); b.fill();
      }
      b.beginPath(); path(sphere); b.fillStyle = colors.sea; b.fill();
      b.save(); b.clip();
      if (colors.graticule) { b.beginPath(); path(grat); b.strokeStyle = colors.graticule; b.lineWidth = .6; b.stroke(); }
      var lp = strokePath(items('land'), vr);
      b.fillStyle = colors.land; b.fill(lp);
      if (c50) { b.strokeStyle = colors.border; b.lineWidth = .6; b.lineJoin = 'round'; b.stroke(strokePath(items('borders'), vr)); }
      b.strokeStyle = colors.coast; b.lineWidth = clamp(.9 + view.zoom * .12, .9, 1.7); b.lineJoin = 'round'; b.stroke(lp);
      if (shade > 0) { // limb darkening + a soft highlight, for volume
        var sg = b.createRadialGradient(cx - R * .28, cy - R * .34, R * .15, cx, cy, R * 1.02);
        sg.addColorStop(0, 'rgba(255,255,255,' + (.10 * shade).toFixed(3) + ')');
        sg.addColorStop(.55, 'rgba(255,255,255,0)'); sg.addColorStop(.82, 'rgba(4,12,24,' + (.16 * shade).toFixed(3) + ')');
        sg.addColorStop(1, 'rgba(4,12,24,' + (.62 * shade).toFixed(3) + ')');
        b.fillStyle = sg; b.fillRect(0, 0, W, H);
      }
      b.restore(); path.context(ctx);
    }
    function draw() {
      if (!proj || !W || !H || !land110) return false;
      var L = layout(view); R = L.r; cx = L.x; cy = L.y;
      applyProj(proj, view, L); applyProj(projL, view, L); applyProj(projF, view, L);
      var inside = cx - R >= 0 && cx + R <= W && cy - R >= 0 && cy + R <= H; // whole disc visible: no rectangle clipping needed
      proj.clipExtent(inside ? null : [[-24, -24], [W + 24, H + 24]]); projL.clipExtent(proj.clipExtent());
      if (baseDirty || baseCv.width !== canvas.width || baseCv.height !== canvas.height) {
        baseCv.width = canvas.width; baseCv.height = canvas.height; renderBase(); baseDirty = false;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(baseCv, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (routes.length) { ctx.save(); ctx.beginPath(); path(sphere); ctx.clip(); drawRoutes(performance.now()); ctx.restore(); }
      ctx.beginPath(); path(sphere); ctx.strokeStyle = rgba(col.coast, .55); ctx.lineWidth = 1; ctx.stroke();
      if (focused && host.matches(':focus-visible')) { ctx.beginPath(); path(sphere); ctx.strokeStyle = '#B82845'; ctx.lineWidth = 3; ctx.stroke(); }
      updatePins(); return true;
    }
    function routeProgress(rt, now) { return reduced() ? 1 : clamp((now - rt.t0) / 700, 0, 1); }
    function drawRoutes(now) {
      if (!routes.length) return;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      [[5.5, 'rgba(255,255,255,.8)'], [3, colors.route]].forEach(function (s) {
        ctx.lineWidth = s[0]; ctx.strokeStyle = s[1];
        routes.forEach(function (rt) {
          var p = ease(routeProgress(rt, now)); if (p <= 0) return;
          ctx.beginPath(); path({ type: 'LineString', coordinates: [rt.a, p >= 1 ? rt.b : rt.interp(p)] }); ctx.stroke();
        });
      });
    }
    function sepDist(lat, lon) { return d3g.geoDistance([lon, lat], [view.lon, view.lat]); }
    function updatePins() {
      var live = [];
      for (var i = 0; i < pinsList.length; i++) {
        var P = pinsList[i], pl = P.place, xy = projF([pl.lon, pl.lat]); if (!xy) continue;
        var d = sepDist(pl.lat, pl.lon), behind = d > Math.PI / 2 - .035;
        if (behind !== P.behind) {
          P.behind = behind; P.el.classList.toggle('g2-behind', behind);
          P.el.tabIndex = behind ? -1 : 0; behind ? P.el.setAttribute('aria-hidden', 'true') : P.el.removeAttribute('aria-hidden');
        }
        P.x = xy[0]; P.y = xy[1];
        P.el.style.transform = 'translate3d(' + xy[0].toFixed(1) + 'px,' + xy[1].toFixed(1) + 'px,0) translate(-50%,-50%)';
        P.el.style.zIndex = behind ? 0 : Math.round(Math.cos(d) * 1000) + (i === hiIdx ? 2000 : 0) + 1;
        if (!behind) live.push(i);
      }
      if (!labels) return;
      // label declutter: highlighted, then newest first; try the preferred side, then the other, else hide the label
      live.sort(function (a, b) { return (b === hiIdx) - (a === hiIdx) || b - a; });
      var placed = [];
      var av = opts.avoid ? opts.avoid() : []; // v3: page-supplied screen rects (kept row, count) that a label must stay out of
      var me, hit = function (r) { return r[0] < 0 || r[2] > W || av.some(function (q) { return r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]; }) || placed.some(function (q) { return q[4] !== me && r[0] < q[2] + 4 && r[2] > q[0] - 4 && r[1] < q[3] + 3 && r[3] > q[1] - 3; }); };
      live.forEach(function (i) { var h = (pinsList[i].el.offsetWidth || 40) / 2, P = pinsList[i]; placed.push([P.x - h, P.y - h, P.x + h, P.y + h, i]); });
      live.forEach(function (i) {
        var P = pinsList[i], lb = P.el.querySelector('.g2-label'), h = (P.el.offsetWidth || 40) / 2; me = i;
        if (!lb) return;
        if (!P.lw) { P.lw = lb.offsetWidth + 7; P.lh = lb.offsetHeight; }
        var right = [P.x + h, P.y - P.lh / 2, P.x + h + P.lw, P.y + P.lh / 2], left = [P.x - h - P.lw, right[1], P.x - h, right[3]];
        var pref = P.x > W * .6 ? [left, right] : [right, left], pick = hit(pref[0]) ? hit(pref[1]) ? null : pref[1] : pref[0];
        var flip = pick === left, hide = !pick;
        if (flip !== P.flip) { P.flip = flip; P.el.classList.toggle('g2-flip', flip); }
        if (hide !== P.nolabel) { P.nolabel = hide; P.el.classList.toggle('g2-nolabel', hide); }
        if (pick) placed.push(pick.concat(i));
      });
    }

    // ---- loop -------------------------------------------------------------------------------------------------------
    function wake() { if (!raf && !destroyed) { last = performance.now(); raf = requestAnimationFrame(tick); } }
    function tick(now) {
      raf = 0; if (destroyed) return;
      var dt = Math.min(now - last, 50); last = now; moved = false;
      if (tween && drag && drag.on) { var dc = tween; tween = null; dc.res(false); } /* PATCH v3.1: a drag in progress always wins over a flight started under it */
      if (tween) {
        var p = clamp((now - tween.t0) / tween.dur, 0, 1), e = ease(p), c = tween.interp(e);
        view.lon = c[0]; view.lat = c[1];
        view.zoom = clamp(Math.exp(tween.z0 + (tween.z1 - tween.z0) * e - tween.dip * Math.sin(Math.PI * e)), ZMIN, ZMAX);
        moved = true;
        if (p >= 1) { var t = tween; tween = null; view.lon = t.to.lon; view.lat = t.to.lat; view.zoom = t.to.zoom; t.res(true); }
      } else if (!drag && (vx || vy) && !reduced()) {
        rotatePx(vx * dt, vy * dt); var f = Math.exp(-dt / 320); vx *= f; vy *= f;
        if (Math.hypot(vx, vy) < .008) vx = vy = 0;
      } else if (!drag && auto && !reduced()) { view.lon = wrapLon(view.lon + auto * dt / 1000); moved = true; }
      if (moved) { baseDirty = true; fine = false; settleAt = now + 160; }
      else if (settleAt && now >= settleAt) { settleAt = 0; fine = baseDirty = dirty = true; }
      var animRoute = routes.some(function (rt) { return !reduced() && now - rt.t0 < 720; });
      if (dirty || moved || animRoute) {
        var ok = draw(); dirty = !ok;
        if (ok && !firstFrame) { firstFrame = true; readyRes(); }
        if (ok && moved) { var v = viewOut(); changeFns.forEach(function (fn) { fn(v); }); }
      }
      if (settleAt || tween || drag || vx || vy || (auto && !reduced()) || animRoute) wake();
    }
    var wrapLon = function (l) { return ((l + 540) % 360) - 180; };
    var viewOut = function () { return { lat: view.lat, lon: view.lon, zoom: view.zoom, r: R }; };
    function rotatePx(dx, dy) {
      var k = 180 / (Math.PI * R);
      view.lon = wrapLon(view.lon - dx * k / Math.max(Math.cos(view.lat * RAD), .2));
      view.lat = clamp(view.lat + dy * k, -85, 85); moved = true;
    }

    // ---- camera -----------------------------------------------------------------------------------------------------
    function flyTo(v, ms) {
      ms = ms == null ? 1100 : ms;
      var to = { lat: clamp(v.lat, -85, 85), lon: wrapLon(v.lon), zoom: clamp(v.zoom == null ? view.zoom : v.zoom, ZMIN, ZMAX) };
      if (tween) { var old = tween; tween = null; old.res(false); } /* PATCH v3: cancelled = false */
      if (!setupDone) { view.lat = to.lat; view.lon = to.lon; view.zoom = to.zoom; return Promise.resolve(true); }
      vx = vy = 0;
      var a = [view.lon, view.lat], b = [to.lon, to.lat], dist = d3g.geoDistance(a, b);
      if (ms <= 0 || reduced() || (dist < 1e-6 && Math.abs(Math.log(to.zoom / view.zoom)) < 1e-3)) {
        view.lat = to.lat; view.lon = to.lon; view.zoom = to.zoom; dirty = moved = baseDirty = true; fine = false; settleAt = performance.now() + 160; wake(); /* PATCH: instant flyTo left the cached base layer stale */
        return new Promise(function (ok) { requestAnimationFrame(function () { ok(true); }); });
      }
      return new Promise(function (res) {
        tween = { t0: performance.now(), dur: ms, to: to, res: res, interp: d3g.geoInterpolate(a, b), z0: Math.log(view.zoom), z1: Math.log(to.zoom),
          dip: Math.log(2.4) * clamp((dist - .3) / 1.0, 0, 1) };
        wake();
      });
    }
    function frame(ms) {
      if (!pinsList.length) return flyTo({ lat: view.lat, lon: view.lon, zoom: 1 }, ms);
      var X = 0, Y = 0, Z = 0;
      pinsList.forEach(function (P) {
        var la = P.place.lat * RAD, lo = P.place.lon * RAD;
        X += Math.cos(la) * Math.cos(lo); Y += Math.cos(la) * Math.sin(lo); Z += Math.sin(la);
      });
      var n = Math.hypot(X, Y, Z), cLat, cLon;
      if (n < 1e-3 * pinsList.length) { cLat = pinsList[0].place.lat; cLon = pinsList[0].place.lon; }
      else { cLat = Math.atan2(Z, Math.hypot(X, Y)) / RAD; cLon = Math.atan2(Y, X) / RAD; }
      var tp = d3g.geoOrthographic().clipAngle(90), pad = Math.min(56, Math.min(W, H) * .12);
      function at(z) { // view that centres the centroid on the host centre, honouring the anchor offset
        var rr = fill * Math.min(W, H) / 2 * Math.pow(z, 1.35), dy = (anchor.y - .5) * H, dx = (anchor.x - .5) * W;
        var lat = clamp(cLat - Math.asin(clamp(dy / rr, -.9, .9)) / RAD, -85, 85);
        return { lat: lat, lon: wrapLon(cLon - Math.asin(clamp(dx / rr, -.9, .9)) / RAD / Math.max(Math.cos(lat * RAD), .3)), zoom: z };
      }
      function fits(z) {
        var v = at(z), L = layout(v); applyProj(tp, v, L);
        return pinsList.every(function (P) {
          var q = tp([P.place.lon, P.place.lat]);
          return d3g.geoDistance([P.place.lon, P.place.lat], [v.lon, v.lat]) < 1.4 && q[0] >= pad && q[0] <= W - pad && q[1] >= pad && q[1] <= H - pad && Math.hypot(q[0] - L.x, q[1] - L.y) < L.r * .93;
        });
      }
      var spread = Math.max.apply(null, pinsList.map(function (P) { return d3g.geoDistance([P.place.lon, P.place.lat], [cLon, cLat]); }));
      var lo = ZMIN, hi = pinsList.length === 1 ? 3 : spread > .5 ? 1.1 : 5; // far-apart pins: keep the limb in view so it still reads as a globe
      if (fits(hi)) lo = hi; else for (var i = 0; i < 18; i++) { var mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
      return flyTo(at(lo), ms);
    }

    // ---- pins -------------------------------------------------------------------------------------------------------
    function defaultPin(pl) {
      var b = document.createElement('button'); b.type = 'button';
      b.setAttribute('aria-label', (pl.title || '') + (pl.city ? ', ' + pl.city : ''));
      var ph = document.createElement('span'); ph.className = 'g2-ph';
      if (pl.photo600) { var im = document.createElement('img'); im.src = pl.photo600; im.alt = ''; im.draggable = false; ph.appendChild(im); }
      var lb = document.createElement('span'); lb.className = 'g2-label';
      var t = document.createElement('b'); t.textContent = pl.title || ''; var c = document.createElement('i'); c.textContent = pl.city || '';
      lb.appendChild(t); lb.appendChild(c); b.appendChild(ph); b.appendChild(lb); return b;
    }
    function addPin(place) {
      var index = pinsList.length, el = (opts.pin || defaultPin)(place, index);
      el.classList.add('g2-pin', 'g2-new'); setTimeout(function () { el.classList.remove('g2-new'); }, 750);
      el.addEventListener('click', function () { if (suppress) return; handlers.forEach(function (fn) { fn(index, place, el); }); });
      overlay.appendChild(el);
      var P = { el: el, place: place, behind: null, flip: null }; pinsList.push(P);
      if (index > 0 && setupDone) {
        var pr = pinsList[index - 1].place, a = [pr.lon, pr.lat], b = [place.lon, place.lat];
        routes.push({ a: a, b: b, interp: d3g.geoInterpolate(a, b), t0: performance.now() });
      }
      dirty = true; wake(); if (setupDone) { try { updatePins(); } catch (e) {} }
      return { el: el, index: index };
    }

    // ---- input ------------------------------------------------------------------------------------------------------
    function onDown(e) {
      if (!isInteractive || e.button > 0 || !e.isPrimary) return;
      var t = e.target; if (t !== canvas && t !== overlay && !(t.closest && t.closest('.g2-pin'))) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), on: false }; vx = vy = 0;
    }
    function onMove(e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.on) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
        drag.on = true; wantDetail(); host.classList.add('g2-drag'); try { host.setPointerCapture(e.pointerId); } catch (x) {}
        if (tween) { var o = tween; tween = null; o.res(false); } auto = 0; /* PATCH v3: a drag cancels the flight (resolves false) and the auto-rotate */
        drag.lx = e.clientX; drag.ly = e.clientY;
      }
      var now = performance.now(), dt = Math.max(now - drag.t, 1), dx = e.clientX - drag.lx, dy = e.clientY - drag.ly;
      vx = .7 * (dx / dt) + .3 * vx; vy = .7 * (dy / dt) + .3 * vy;
      drag.lx = e.clientX; drag.ly = e.clientY; drag.t = now;
      rotatePx(dx, dy); wake();
    }
    function onUp(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var was = drag.on; drag.on = false; host.classList.remove('g2-drag');
      if (was) { suppress = true; setTimeout(function () { suppress = false; }, 0); try { host.releasePointerCapture(e.pointerId); } catch (x) {} }
      if (!was || performance.now() - drag.t > 90) vx = vy = 0;
      drag = null; wake();
    }
    function onKey(e) {
      if (!isInteractive || e.target !== host) return;
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return;
      e.preventDefault(); wantDetail();
      var b = tween ? tween.to : view, step = 14 / Math.sqrt(view.zoom);
      flyTo({ lat: b.lat + d[1] * step, lon: b.lon + d[0] * step / Math.max(Math.cos(b.lat * RAD), .3), zoom: b.zoom }, 260);
    }
    var onFocus = function () { focused = true; dirty = true; wake(); }, onBlur = function () { focused = false; dirty = true; wake(); };
    var onClickCap = function (e) { if (suppress) { e.stopPropagation(); e.preventDefault(); } };
    host.addEventListener('pointerdown', onDown); host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerup', onUp); host.addEventListener('pointercancel', onUp);
    host.addEventListener('keydown', onKey); host.addEventListener('focus', onFocus); host.addEventListener('blur', onBlur);
    host.addEventListener('click', onClickCap, true);

    // ---- startup ----------------------------------------------------------------------------------------------------
    var setupDone = false, readyRes, failRej;
    var readyP = new Promise(function (ok, bad) { readyRes = ok; failRej = bad; });
    resize();
    // Bb0e7a6: the 234 KB detailed map comes at once on a fast link (Safari has no navigator.connection: counted as fast), else at the first drag, arrow key or save
    var wantDetail, detail = new Promise(function (ok) { wantDetail = ok; }), nc = navigator.connection;
    if (!nc || (nc.effectiveType === '4g' && !nc.saveData)) wantDetail();
    Promise.resolve(opts.after).then(function () { return loadLibs(base); }).then(function () { // opts.after: a promise to wait for before any map work
      setup(); setupDone = true;
      // routes for pins added before the libs arrived
      pinsList.forEach(function (P, i) {
        if (!i) return; var pr = pinsList[i - 1].place, a = [pr.lon, pr.lat], b = [P.place.lon, P.place.lat];
        routes.push({ a: a, b: b, interp: d3g.geoInterpolate(a, b), t0: performance.now() });
      });
      return loadJSON(base + 'vendor/land-110m.json');
    }).then(function (j) {
      land110 = pieces(geoms(tj.feature(j, j.objects.land)), 0); dirty = baseDirty = true; wake();
      return detail.then(function () { return loadJSON(base + 'vendor/countries-50m.json'); }).then(function (c) {
        return readyP.then(function () { return c; });
      });
    }).then(function (c) {
      if (destroyed) return;
      c50 = { land: geoms(tj.feature(c, c.objects.land)), borders: [tj.mesh(c, c.objects.countries, function (a, b) { return a !== b; })] }; lodCache = {};
      dirty = baseDirty = true; wake();
    }).catch(function (err) { console.error(err); failRej(err); });

    var api = {
      ready: readyP,
      flyTo: flyTo, frame: frame, addPin: addPin, detail: wantDetail,
      pins: function () { return pinsList.map(function (P) { return { el: P.el, place: P.place }; }); },
      project: function (lat, lon) {
        if (!setupDone || !W) return { x: W / 2, y: H / 2, visible: false };
        var q = projF([lon, lat]) || [0, 0]; return { x: q[0], y: q[1], visible: sepDist(lat, lon) < Math.PI / 2 };
      },
      onPin: function (fn) { handlers.push(fn); },
      highlight: function (i) {
        hiIdx = i == null ? null : i;
        pinsList.forEach(function (P, k) { P.el.classList.toggle('g2-hi', k === hiIdx); }); dirty = true; wake();
      },
      autoRotate: function (d) { auto = +d || 0; wake(); },
      interactive: function (on) {
        isInteractive = !!on; host.classList.toggle('g2-still', !isInteractive);
        if (isInteractive) host.setAttribute('tabindex', '0'); else { host.removeAttribute('tabindex'); vx = vy = 0; }
      },
      onChange: function (fn) { changeFns.push(fn); },
      clear: function () {
        pinsList.forEach(function (P) { P.el.remove(); }); pinsList = []; routes = []; hiIdx = null; dirty = true; wake();
      },
      destroy: function () {
        destroyed = true; if (raf) cancelAnimationFrame(raf); if (ro) ro.disconnect(); else window.removeEventListener('resize', resize);
        ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'keydown', 'focus', 'blur'].forEach(function (n, i) {
          host.removeEventListener(n, [onDown, onMove, onUp, onUp, onKey, onFocus, onBlur][i]);
        });
        host.removeEventListener('click', onClickCap, true);
        canvas.remove(); overlay.remove(); host.classList.remove('g2-host', 'g2-drag', 'g2-still');
        if (tween) { tween.res(false); tween = null; }
      },
      view: viewOut,
      bench: function (n) {
        n = n || 40; var ts = [], js = [], keep = { lon: view.lon, lat: view.lat }, a = auto; auto = 0;
        for (var i = 0; i < n; i++) {
          view.lon = wrapLon(keep.lon + i * 3); view.lat = keep.lat; baseDirty = true; fine = false;
          var t0 = performance.now(); draw(); js.push(performance.now() - t0); ctx.getImageData(0, 0, 1, 1); ts.push(performance.now() - t0);
        }
        var st = []; fine = true; view.lon = keep.lon; view.lat = keep.lat;
        for (i = 0; i < 12; i++) { baseDirty = true; var t1 = performance.now(); draw(); ctx.getImageData(0, 0, 1, 1); st.push(performance.now() - t1); }
        st.sort(function (x, y) { return x - y; }); auto = a; dirty = baseDirty = true; wake();
        ts.sort(function (x, y) { return x - y; }); js.sort(function (x, y) { return x - y; });
        return { median: +ts[ts.length >> 1].toFixed(2), jsMedian: +js[js.length >> 1].toFixed(2), p95: +ts[Math.floor(n * .95)].toFixed(2), n: n, stillMedian: +st[6].toFixed(2), diameter: Math.round(R * 2), data50: !!c50 };
      }
    };
    return api;
  }
  NSGlobe2.presets = PRESETS;
  window.NSGlobe2 = NSGlobe2;
})();
