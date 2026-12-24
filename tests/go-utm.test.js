// Run: node --test tests/go-utm.test.js
// Bb23ac4: /go/app share links (utm_source=share&utm_medium=<surface>) keep their utm_* in the Play referrer and the App Store ct.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const APPSTORE = "https://apps.apple.com/app/id6825559595";

const edge = import(pathToFileURL(path.join(__dirname, "..", "netlify/edge-functions/go.js"))).then((m) => m.default);
// No sec-fetch-user header, so the handler never counts (no network call).
const hit = async (p, ua) => (await edge)(new Request("https://nomadswipe.com" + p, { headers: { "user-agent": ua } }), {});

test("share link forwards utm_source, utm_medium and utm_content into the Play referrer", async () => {
  const r = await hit("/go/app/quiz/my-slug?utm_source=share&utm_medium=quiz&utm_content=btn", ANDROID);
  assert.equal(r.status, 302);
  const u = new URL(r.headers.get("location"));
  assert.equal(u.origin + u.pathname, "https://play.google.com/store/apps/details");
  assert.equal(u.searchParams.get("utm_source"), "share");
  assert.equal(u.searchParams.get("utm_medium"), "quiz");
  assert.equal(u.searchParams.get("referrer"), "utm_source=share&utm_medium=quiz&utm_campaign=my-slug&utm_content=btn");
});

test("share link on iPhone puts utm_source-utm_medium into the App Store ct", async () => {
  const r = await hit("/go/app/quiz/my-slug?utm_source=share&utm_medium=quiz", IPHONE);
  assert.equal(r.headers.get("location"), APPSTORE + "?ct=share-quiz");
});

test("no utm keeps the Play defaults and the plain App Store link", async () => {
  const a = await hit("/go/app/quiz/my-slug", ANDROID);
  assert.equal(new URL(a.headers.get("location")).searchParams.get("referrer"), "utm_source=nomadswipe.com&utm_medium=quiz&utm_campaign=my-slug");
  const i = await hit("/go/app/quiz/my-slug", IPHONE);
  assert.equal(i.headers.get("location"), APPSTORE + "?ct=quiz-my-slug");
});

test("junk utm values are dropped and the defaults stay", async () => {
  const junk = "/go/app/quiz/my-slug?utm_source=sh%20are&utm_medium=x%26y&utm_campaign=" + "a".repeat(65) + "&utm_content=%3Cb%3E";
  const a = await hit(junk, ANDROID);
  assert.equal(new URL(a.headers.get("location")).searchParams.get("referrer"), "utm_source=nomadswipe.com&utm_medium=quiz&utm_campaign=my-slug");
  const i = await hit(junk, IPHONE);
  assert.equal(i.headers.get("location"), APPSTORE + "?ct=quiz-my-slug");
});

test("ct is cut to 40 characters", async () => {
  const r = await hit("/go/app/quiz/my-slug?utm_source=" + "a".repeat(30) + "&utm_medium=" + "b".repeat(30), IPHONE);
  const ct = new URL(r.headers.get("location")).searchParams.get("ct");
  assert.equal(ct, ("a".repeat(30) + "-" + "b".repeat(30)).slice(0, 40));
  assert.equal(ct.length, 40);
});

test("iPhone never gets Play: every go kind keeps ct from the share link", async () => {
  for (const kind of ["play", "app", "ios"]) {
    const r = await hit(`/go/${kind}/quiz/my-slug?utm_source=share&utm_medium=quiz`, IPHONE);
    assert.equal(r.headers.get("location"), APPSTORE + "?ct=share-quiz");
  }
});

test("a computer carries the utm values to /get and on to the phone link", async () => {
  const r = await hit("/go/app/quiz/my-slug?d=rome&utm_source=share&utm_medium=quiz", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36");
  const loc = r.headers.get("location");
  assert.equal(loc, "/get?s=my-slug&d=rome&utm_source=share&utm_medium=quiz");
  const html = require("node:fs").readFileSync(path.join(__dirname, "..", "get.html"), "utf8");
  const nsPhoneLink = new Function(html.split("/* nsPhone:start */")[1].split("/* nsPhone:end */")[0] + "return nsPhoneLink;")();
  const phone = nsPhoneLink(loc.slice(4));
  assert.equal(phone, "https://nomadswipe.com/go/app/qr/my-slug?d=rome&utm_source=share&utm_medium=quiz");
  const p = await hit(phone.slice("https://nomadswipe.com".length), ANDROID);
  assert.equal(new URL(p.headers.get("location")).searchParams.get("referrer"), "utm_source=share&utm_medium=quiz&utm_campaign=my-slug&nsdest=rome");
});

test("a city page keeps its city when the link brings its own utm_content", async () => {
  const r = await hit("/go/app/top/rome-2-day-itinerary?utm_content=btn", ANDROID);
  const ref = new URL(r.headers.get("location")).searchParams.get("referrer");
  assert.equal(ref, "utm_source=nomadswipe.com&utm_medium=top&utm_campaign=rome-2-day-itinerary&utm_content=btn&nsdest=rome");
});

test("every localised get page builds the phone link with the same code as the English one", () => {
  const fs = require("node:fs"), block = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r\n/g, "\n").split("/* nsPhone:start */")[1].split("/* nsPhone:end */")[0];
  for (const l of ["es", "de", "fr", "it", "pt"]) assert.equal(block(l + "/get.html"), block("get.html"), l);
});
