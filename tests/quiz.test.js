// Run: node --test tests/quiz.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { pickCity, CITIES, QUESTIONS, PLAY } = require("../static/quiz.js");

const ids = QUESTIONS.map((q) => q.id);
const pick = (overrides) => {
  const base = { budget: "value", climate: "mild", pace: "slow", interest: "river" };
  return pickCity({ ...base, ...overrides });
};

test("all-Porto answers map to porto", () => {
  assert.equal(pick({}), "porto");
});

test("all-Barcelona answers map to barcelona", () => {
  assert.equal(pick({ budget: "splurge", climate: "hot", pace: "fast", interest: "art" }), "barcelona");
});

test("majority wins: three Barcelona answers beat one Porto answer", () => {
  assert.equal(pick({ budget: "splurge", climate: "hot", pace: "fast", interest: "river" }), "barcelona");
});

test("2-2 tie goes to the interest answer", () => {
  assert.equal(pick({ budget: "splurge", climate: "hot", pace: "slow", interest: "river" }), "porto");
  assert.equal(pick({ budget: "value", climate: "mild", pace: "fast", interest: "art" }), "barcelona");
});

test("missing or unknown answer returns null", () => {
  assert.equal(pickCity({ budget: "value", climate: "mild", pace: "slow" }), null);
  assert.equal(pick({ pace: "nonsense" }), null);
});

test("every question has exactly two options, each mapping to a known city", () => {
  for (const q of QUESTIONS) {
    assert.equal(q.options.length, 2, q.id);
    for (const o of q.options) assert.ok(CITIES[o.city], `${q.id}:${o.v}`);
  }
  assert.deepEqual(ids, ["budget", "climate", "pace", "interest"]);
});

test("each city has three places and the store link is the counted /go/ link", () => {
  for (const c of Object.values(CITIES)) assert.equal(c.places.length, 3, c.name);
  // 2026-12-22 (SEARCH.md, store button for the reader's phone): was a direct Play URL, so iPhone readers landed on Play
  assert.equal(PLAY, "/go/app/inline/which-city-fits-you");
});

test("static page: canonical, robots, Play link and sitemap entry are present", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "alternatives/which-city-fits-you.html"), "utf8");
  assert.match(html, /<link rel="canonical" href="https:\/\/nomadswipe\.com\/alternatives\/which-city-fits-you\.html">/);
  assert.match(html, /\/go\/play\/inline\/which-city-fits-you/);
  assert.doesNotMatch(html, /I built|my app/i);
  const sitemap = fs.readFileSync(path.join(root, "sitemap.xml"), "utf8");
  assert.match(sitemap, /<loc>https:\/\/nomadswipe\.com\/alternatives\/which-city-fits-you\.html<\/loc>/);
});

test("static page: no coverage wording, live region and consent padding are present", () => {
  const html = fs.readFileSync(path.join(__dirname, "../alternatives/which-city-fits-you.html"), "utf8");
  assert.doesNotMatch(html, /covered so far/i);
  assert.match(html, /NomadSwipe works in any city worldwide\./);
  assert.match(html, /<div id="quiz" aria-live="polite">/);
  assert.match(html, /<link rel="stylesheet" href="\/static\/quiz\.css">/);
  const css = fs.readFileSync(path.join(__dirname, "../static/quiz.css"), "utf8");
  assert.match(css, /html\.ns-consent-on body \{ padding-bottom: var\(--ns-consent-h\); \}/);
});

// Minimal DOM stub: enough for render(), click and focus in static/quiz.js. Runs the real script in a vm
// context without `module`, so the DOM layer (not the exported pure functions) is what executes.
function loadQuizDom(attrs = {}, extra = {}) {
  const events = [];
  const doc = { activeElement: null, getElementById: (id) => (id === "quiz" ? root : null), createElement: (tag) => makeNode(tag), head: { appendChild() {} } };
  function makeNode(tag) {
    const listeners = {};
    return {
      tagName: tag, children: [], parentNode: null, attrs: {}, className: "", type: "", href: "", _text: "",
      set textContent(v) { for (const c of this.children) c.parentNode = null; this.children = []; this._text = String(v); },
      get textContent() { return this._text; },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); },
      click() { (listeners.click || []).forEach((f) => f({ type: "click" })); },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
      focus() { doc.activeElement = this; },
    };
  }
  const root = makeNode("div");
  Object.assign(root.attrs, attrs);
  const sandbox = { document: doc, window: { gtag: (cmd, name) => { if (cmd === "event") events.push(name); } }, ...extra };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../static/quiz.js"), "utf8"), sandbox);
  loadQuizDom.last = doc;
  return { root, doc, events };
}
const inRoot = (n, root) => { for (let p = n; p; p = p.parentNode) if (p === root) return true; return false; };
const answerFirst = (root) => root.children.find((c) => c.tagName === "fieldset").children.filter((c) => c.tagName === "button")[0].click();

test("answering moves focus to the next first answer; the result heading takes focus at the end", () => {
  const { root, doc } = loadQuizDom();
  assert.equal(doc.activeElement, null, "page load does not steal focus");
  answerFirst(root);
  assert.ok(inRoot(doc.activeElement, root), "focus stays inside #quiz");
  assert.equal(doc.activeElement.textContent, QUESTIONS[1].options[0].label);
  for (let i = 0; i < 3; i++) answerFirst(root);
  assert.equal(doc.activeElement.textContent, "Your city: Porto");
  assert.ok(inRoot(doc.activeElement, root));
  assert.equal(doc.activeElement.attrs.tabindex, "-1");
});

test("quiz_start and quiz_done fire once per run, including after Start over", () => {
  const { root, doc, events } = loadQuizDom();
  const runOnce = () => { for (let i = 0; i < 4; i++) answerFirst(root); };
  runOnce();
  assert.deepEqual(events, ["quiz_start", "quiz_done"]);
  root.children[root.children.length - 1].click(); // Start over
  assert.equal(doc.activeElement.textContent, QUESTIONS[0].options[0].label, "restart focuses the first question");
  assert.deepEqual(events, ["quiz_start", "quiz_done"]);
  runOnce();
  assert.deepEqual(events, ["quiz_start", "quiz_done", "quiz_start", "quiz_done"]);
});

test("the result button names the city, so the app opens on its deck", () => {
  const { root } = loadQuizDom();
  for (let i = 0; i < 4; i++) answerFirst(root);
  const a = root.children.find((c) => c.className === "play");
  assert.equal(root.children.filter((c) => c.textContent === "Share this result").length, 1);
  assert.match(a.href, /^\/go\/app\/inline\/which-city-fits-you\?d=(porto|barcelona)$/);
});

test("in the iframe embed the result has one /go link that opens a new tab (Bf0657a)", () => {
  const { root } = loadQuizDom({ "data-go": "/go/app/embed/quiz" });
  for (let i = 0; i < 4; i++) answerFirst(root);
  const links = root.children.filter((c) => c.tagName === "a");
  assert.equal(links.length, 1);
  assert.equal(root.children.filter((c) => c.textContent === "Share this result").length, 0);
  assert.match(links[0].href, /^\/go\/app\/embed\/quiz\?d=(porto|barcelona)$/);
  assert.deepEqual([links[0].target, links[0].rel], ["_blank", "noopener"]);
});

test("share card: 1200x630 with the matched city, a quiz-share link and a Play link that names the city (Beee7d3)", () => {
  const { drawCard, sharePlay, shareText, SHARE_URL } = require("../static/quiz.js");
  assert.match(SHARE_URL, /which-city-fits-you\.html\?utm_source=quiz-share$/);
  for (const [key, city] of Object.entries(CITIES)) {
    const texts = [], canvas = { getContext: () => ({ measureText: (t) => ({ width: t.length * 17 }), fillText: (t) => texts.push(t), fillRect() {} }) };
    let encoded;
    drawCard(canvas, key, () => ({ addData: (d) => { encoded = d; }, make() {}, getModuleCount: () => 41, isDark: () => false }));
    assert.deepEqual([canvas.width, canvas.height], [1200, 630]);
    assert.ok(texts.includes(city.name));
    assert.equal(encoded, sharePlay(key));
    const ref = new URL(encoded).searchParams.get("referrer");
    assert.equal(new URLSearchParams(ref).get("nsdest"), key);
    assert.equal(new URLSearchParams(ref).get("utm_source"), "quiz-share");
    assert.ok(shareText(key).includes(SHARE_URL) && shareText(key).includes(encoded));
    drawCard(canvas, key); // QR script not loaded yet: still draws
  }
});

test("a failed share sheet saves the image instead; closing the sheet does not (Beee7d3)", async () => {
  for (const [error, saved] of [["NotAllowedError", 1], ["AbortError", 0]]) {
    let downloads = 0;
    const { root, events } = loadQuizDom({}, {
      navigator: { canShare: () => true, share: () => Promise.reject({ name: error }) },
      File: function () {}, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} }, setTimeout: () => {},
    });
    for (let i = 0; i < 4; i++) answerFirst(root);
    const doc = loadQuizDom.last;
    const make = doc.createElement;
    const ctx = { measureText: () => ({ width: 0 }), fillText() {}, fillRect() {} };
    doc.createElement = (tag) => tag === "canvas" ? { getContext: () => ctx, toBlob: (f) => f({}) }
      : tag === "a" ? { click: () => { downloads++; } } : make(tag);
    root.children.find((c) => c.textContent === "Share this result").click();
    await new Promise((r) => setImmediate(r));
    assert.equal(downloads, saved, error);
    assert.equal(events.filter((e) => e === "quiz_share").length, saved, error);
  }
});
