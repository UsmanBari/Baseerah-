// Hadith (Bukhari, Muslim) and Listen mode — browser checks.
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const assert = require("assert");
const PORT = 8098;
const root = path.join(__dirname, "..");
const chapter = (b, c) => JSON.parse(fs.readFileSync(path.join(root, "data", "hadith", b, `${c}.json`), "utf8"));

(async () => {
  const server = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 1200));
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    // Audio never really plays in the test browser: "play" succeeds at once.
    await ctx.addInitScript(() => {
      window.__played = [];
      HTMLMediaElement.prototype.play = function () {
        window.__played.push(this.src);
        Object.defineProperty(this, "paused", { configurable: true, get: () => false });
        this.dispatchEvent(new Event("play"));
        return Promise.resolve();
      };
      HTMLMediaElement.prototype.pause = function () {
        Object.defineProperty(this, "paused", { configurable: true, get: () => true });
        this.dispatchEvent(new Event("pause"));
      };
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));

    // Home: six tools including Hadith and Listen
    await p.goto(`http://localhost:${PORT}/#home`);
    await p.waitForSelector(".tile-hadith-card");
    assert.strictEqual(await p.locator(".home-tool").count(), 5, "five home tools");
    assert.strictEqual(await p.locator(".home-tool[data-nav='listen']").count(), 1, "Listen tool");
    await p.locator(".tile-hadith-card").click();
    await p.waitForSelector(".hd-book");
    assert.strictEqual(await p.locator(".hd-book").count(), 2, "Bukhari and Muslim");
    console.log("  PASS: home Hadith card opens Hadith with both books");

    // Book → chapter list → chapter 1, text identical to the data file
    await p.locator(".hd-book-bukhari").click();
    await p.waitForSelector(".hd-chapter");
    assert.strictEqual(await p.locator(".hd-chapter").count(), 97, "97 Bukhari chapters");
    await p.locator(".hd-chapter").first().click();
    await p.waitForSelector(".hd-card");
    const src = chapter("bukhari", 1)[0];
    const card = p.locator(".hd-card").first();
    assert.strictEqual(await card.locator(".hd-ar").textContent(), src[1], "Arabic unchanged");
    assert.strictEqual(await card.locator(".hd-en").textContent(), src[3], "English unchanged");
    assert.strictEqual(await card.locator(".hd-ur").textContent(), src[2], "Urdu unchanged");
    console.log("  PASS: chapter shows the source text exactly (Arabic, Urdu, English)");

    // Show/hide languages
    const arBtn = p.locator(".hd-show-btn[data-show='ar']");
    const wasOn = (await arBtn.getAttribute("aria-pressed")) === "true";
    await arBtn.click();
    assert.strictEqual(await card.locator(".hd-ar").isVisible(), !wasOn, "Arabic toggles");
    await arBtn.click();
    console.log("  PASS: language toggles");

    // Save → saved list
    await card.locator("[data-act='save']").click();
    assert.strictEqual(await card.locator("[data-act='save']").getAttribute("aria-pressed"), "true");
    await p.evaluate(() => { location.hash = "#hadith/saved"; });
    await p.waitForSelector(".hd-saved-list .hd-result");
    assert.match(await p.locator(".hd-saved-list .hd-result-ref").first().textContent(), /Sahih al-Bukhari 1/);
    console.log("  PASS: save a hadith");

    // Open by number (Muslim 93 = first hadith of the Book of Faith)
    await p.evaluate(() => { location.hash = "#hadith/muslim/n/93"; });
    await p.waitForFunction(() => location.hash === "#hadith/muslim/1/93", null, { timeout: 15000 });
    await p.waitForSelector(".hd-card.is-focus[data-n='93']");
    console.log("  PASS: open a hadith by its number");

    // Search a whole book
    await p.evaluate(() => { location.hash = "#hadith/bukhari"; });
    await p.waitForSelector("#hd-search-input");
    await p.fill("#hd-search-input", "reward of deeds depends upon the intentions");
    await p.locator(".hd-search button[type='submit']").click();
    await p.waitForSelector(".hd-search-results .hd-result", { timeout: 60000 });
    await p.locator(".hd-search-results .hd-result").first().click();
    await p.waitForSelector(".hd-card.is-focus");
    assert.match(await p.locator(".hd-card.is-focus .hd-en").textContent(), /intentions/);
    console.log("  PASS: search finds the hadith and opens it");

    // Listen mode: Arabic → Urdu translation → next ayah
    await p.evaluate(() => { localStorage.setItem("baseerah_test_marker", "1"); location.hash = "#listen/1/1"; });
    await p.waitForSelector(".ls-play");
    await p.waitForFunction(() => (document.querySelector(".ls-ar") || {}).textContent.length > 5);
    await p.locator("[data-tr='ur']").click();
    await p.locator(".ls-play").click();
    await p.waitForFunction(() => window.__played.length >= 1);
    const step = async () => p.evaluate(async () => {
      const { listenPlayer } = await import("/js/core/listen.js");
      listenPlayer.audio.dispatchEvent(new Event("ended"));
      await new Promise((r) => setTimeout(r, 150));
      return { ...listenPlayer.snapshot(), src: listenPlayer.audio.src };
    });
    const first = await p.evaluate(() => window.__played[0]);
    assert.match(first, /001001\.mp3$/, "starts with Arabic 1:1");
    const s1 = await step();
    assert.strictEqual(s1.part, "tr");
    assert.match(s1.src, /urdu_shamshad_ali_khan_46kbps\/001001\.mp3$/, "then Urdu translation of 1:1");
    const s2 = await step();
    assert.deepStrictEqual([s2.surah, s2.ayah, s2.part], [1, 2, "ar"], "then Arabic 1:2");
    await p.waitForFunction(() => /1:2/.test(document.querySelector(".ls-ref").textContent));
    console.log("  PASS: listen mode — Arabic, Urdu meaning, next ayah");

    // Leaving the screen stops it
    await p.evaluate(() => { location.hash = "#home"; });
    await p.waitForSelector(".home-tool");
    const playing = await p.evaluate(async () => (await import("/js/core/listen.js")).listenPlayer.playing);
    assert.strictEqual(playing, false, "stops when leaving listen mode");

    // Reader headphones button opens listen mode at this surah
    await p.evaluate(() => { location.hash = "#quran/36/1"; });
    await p.waitForSelector(".btn-mobile-listen");
    await p.locator(".btn-mobile-listen").first().click();
    await p.waitForFunction(() => location.hash.startsWith("#listen/36/"));
    console.log("  PASS: reader headphones button");

    // Go to Ayah number pad: real buttons, same-surah scroll and jump to another surah
    await p.evaluate(() => { location.hash = "#quran/2/1"; });
    await p.waitForSelector("#btn-goto-keypad");
    await p.locator("#btn-goto-keypad:visible").first().click();
    const keyBox = await p.locator(".key-btn[data-key='5']").boundingBox();
    assert(keyBox && keyBox.height >= 44 && keyBox.width >= 60, "number keys are big enough to tap");
    for (const k of ["2", "5", "5"]) await p.locator(`.key-btn[data-key='${k}']`).click();
    await p.locator(".btn-jump").click();
    await p.waitForFunction(() => location.hash === "#quran/2/255");
    await p.locator("#btn-goto-keypad:visible").first().click();
    await p.locator(".keypad-field[data-field='surah']").click();
    for (const k of ["3", "6"]) await p.locator(`.key-btn[data-key='${k}']`).click();
    await p.locator(".keypad-field[data-field='ayah']").click();
    for (const k of ["5", "8"]) await p.locator(`.key-btn[data-key='${k}']`).click();
    await p.locator(".btn-jump").click();
    await p.waitForFunction(() => location.hash === "#quran/36/58");
    console.log("  PASS: Go to Ayah (same surah and another surah)");

    // Kiosk: Hadith and Listen are phone-only
    const kctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const k = await kctx.newPage();
    k.on("pageerror", (e) => errors.push(e.message));
    await k.route("**/build-flag.js", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.BASEERAH_BUILD="kiosk";' }));
    await k.goto(`http://localhost:${PORT}/#home`);
    await k.waitForSelector(".tile-hadith-card");
    assert.strictEqual(await k.locator(".home-tool[data-nav='listen']:visible").count(), 0, "no Listen on kiosk");
    await k.locator(".tile-hadith-card").click();
    await k.waitForSelector(".hd-book");
    assert.strictEqual(await k.locator(".hd-saved-link").count(), 0, "no saved list on a shared kiosk");
    await k.evaluate(() => { location.hash = "#hadith/bukhari/1"; });
    await k.waitForSelector(".hd-card");
    assert.strictEqual(await k.locator(".hd-card [data-act='save']").count(), 0, "no Save on kiosk");
    await k.evaluate(() => { location.hash = "#listen/1/1"; });
    await k.waitForFunction(() => location.hash === "#home" || location.hash === "");
    console.log("  PASS: kiosk has Hadith (read-only) and no Listen");

    assert.deepStrictEqual(errors, [], "no page errors");
    console.log("✅ HADITH + LISTEN TESTS PASSED");
  } catch (e) {
    console.error("❌", e.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.kill();
  }
})();
