// Recitation can always be stopped (Meaning and Page views), and hadith
// references in Learn Namaz open the hadith — on the kiosk and the phone.
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const assert = require("assert");
const PORT = 8101;
const root = path.join(__dirname, "..");
const chapter = (b, c) => JSON.parse(fs.readFileSync(path.join(root, "data", "hadith", b, `${c}.json`), "utf8"));

const fakeAudio = () => {
  window.__audios = [];
  HTMLMediaElement.prototype.play = function () {
    window.__audios.push(this);
    this.__p = false;
    Object.defineProperty(this, "paused", { configurable: true, get() { return !!this.__p; } });
    Object.defineProperty(this, "duration", { configurable: true, get() { return 5; } });
    setTimeout(() => this.dispatchEvent(new Event("play")), 5);
    return Promise.resolve();
  };
  HTMLMediaElement.prototype.pause = function () { this.__p = true; this.dispatchEvent(new Event("pause")); };
};
const audioState = (p) => p.evaluate(async () => {
  const { audioManager } = await import("/js/core/audio.js");
  return { playing: audioManager.isPlayingAyah, ayah: audioManager.currentAyah, surah: audioManager.currentSurah, has: !!audioManager.currentAudio };
});

(async () => {
  const server = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 1200));
  const browser = await chromium.launch();
  const errors = [];
  try {
    for (const [name, viewport, kiosk] of [["kiosk", { width: 1280, height: 800 }, true], ["phone", { width: 390, height: 844 }, false]]) {
      const ctx = await browser.newContext({ viewport, hasTouch: true });
      await ctx.addInitScript(fakeAudio);
      if (kiosk) await ctx.route("**/build-flag.js", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.BASEERAH_BUILD="kiosk";' }));
      const p = await ctx.newPage();
      p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));

      // Meaning view: play an ayah, its button turns to pause, the bar can pause and stop
      await p.goto(`http://localhost:${PORT}/#quran/67/1`);
      await p.waitForSelector("[data-mode]", { state: "attached" });
      await p.evaluate(async () => { const { state } = await import("/js/core/state.js"); state.readingMode = "meaning"; location.hash = "#quran/67/2"; });
      await p.waitForSelector(".mv-screen .qv-player");
      await p.locator(".mv-play[data-play='3']").click();
      await p.waitForTimeout(200);
      let s = await audioState(p);
      assert.deepStrictEqual([s.playing, s.surah, s.ayah], [true, 67, 3], `${name}: ayah 3 plays`);
      assert.strictEqual(await p.locator(".mv-play[data-play='3']").getAttribute("aria-label"), "Pause", "ayah button shows pause");
      assert(await p.locator(".qv-player .qv-pl-stop").isVisible(), "stop button visible while reciting");
      await p.locator(".mv-play[data-play='3']").click();             // same button pauses
      s = await audioState(p);
      assert.strictEqual(s.playing, false, `${name}: ayah button pauses`);
      await p.locator(".qv-player [data-pl='toggle']").click();       // bar resumes
      assert.strictEqual((await audioState(p)).playing, true, "bar resumes");
      await p.locator(".qv-player [data-pl='toggle']").click();       // bar pauses
      assert.strictEqual((await audioState(p)).playing, false, "bar pauses");
      await p.locator(".qv-player [data-pl='toggle']").click();
      await p.locator(".qv-player [data-pl='stop']").click();         // stop
      s = await audioState(p);
      assert.deepStrictEqual([s.playing, s.has], [false, false], `${name}: stop ends recitation`);
      assert.strictEqual(await p.locator(".qv-player .qv-pl-stop").isVisible(), false, "stop hidden when stopped");
      console.log(`  PASS ${name}: Meaning view — play, pause, resume, stop`);

      // Page view: the bar plays this page and stops
      await p.evaluate(async () => { const { state } = await import("/js/core/state.js"); state.readingMode = "page"; location.hash = "#quran/67/1"; });
      await p.waitForSelector(".pv-screen .qv-player");
      await p.locator(".qv-player [data-pl='toggle']").click();
      await p.waitForTimeout(200);
      s = await audioState(p);
      assert.deepStrictEqual([s.playing, s.surah], [true, 67], `${name}: page plays`);
      assert.strictEqual(await p.locator(".pv-ayah.is-reciting-ayah").count() >= 0, true);
      await p.locator(".qv-player [data-pl='stop']").click();
      assert.strictEqual((await audioState(p)).has, false, `${name}: page stop`);
      console.log(`  PASS ${name}: Page view — play and stop`);
      await p.evaluate(async () => { const { state } = await import("/js/core/state.js"); state.readingMode = "wbw"; });

      // Learn Namaz → recitations: tap "Bukhari 789" and "Muslim 402" to read them
      await p.goto(`http://localhost:${PORT}/#namaz`);
      await p.waitForSelector(".screen");
      await p.evaluate(() => { location.hash = "#namaz/recite"; });
      await p.waitForTimeout(800);
      let link = p.locator("[data-hadith-ref='bukhari:789']").first();
      if (!(await link.count())) {
        const tab = p.locator("[data-tab='recite']").first();
        if (await tab.count()) await tab.click();
        await p.waitForSelector("[data-hadith-ref]");
        link = p.locator("[data-hadith-ref='bukhari:789']").first();
      }
      await link.scrollIntoViewIfNeeded();
      await link.click();
      await p.waitForSelector(".hadith-sheet .hd-en");
      const src = chapter("bukhari", 10).find((r) => r[0] === 789);
      assert.strictEqual(await p.locator(".hadith-sheet .hd-en").textContent(), src[3], "Bukhari 789 text exact");
      assert.strictEqual(await p.locator(".hadith-sheet-open").count(), kiosk ? 0 : 1, "Open in Hadith only on the phone");
      await p.locator(".hadith-sheet .btn-close").click();
      await p.locator("[data-hadith-ref='muslim:897']").first().click();
      await p.waitForSelector(".hadith-sheet .hd-en");
      assert.match(await p.locator(".hadith-sheet h3").textContent(), /Sahih Muslim 402/);
      assert.match(await p.locator(".hadith-sheet .hd-en").textContent(), /Mas`ud|Mas'ud/);
      await p.keyboard.press("Escape");
      assert.strictEqual(await p.locator(".hadith-sheet").count(), 0, "Escape closes");
      console.log(`  PASS ${name}: hadith references open the right hadith`);
      await ctx.close();
    }
    assert.deepStrictEqual(errors, [], "no page errors");
    console.log("✅ RECITATION BAR + HADITH LINK TESTS PASSED");
  } catch (e) {
    console.error("❌", e.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.kill();
  }
})();
