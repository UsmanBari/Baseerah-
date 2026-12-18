// Word gestures in every reading view: one tap = details (or recite in Words),
// double-tap = recite, long-press = recite — and the tap after a long-press still works.
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");
const assert = require("assert");
const PORT = 8110;
const root = path.join(__dirname, "..");

(async () => {
  const server = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 1200));
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => {
      localStorage.setItem("baseerah_tip_word_recite", "1");
      window.__recited = [];
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(`http://localhost:${PORT}/#home`);
    await p.waitForTimeout(800);
    // Record word recitations instead of playing audio.
    await p.evaluate(async () => {
      const { audioManager } = await import("/js/core/audio.js");
      audioManager.reciteWord = async (s, a, i, onState) => { window.__recited.push(`${s}:${a}:${i}`); if (onState) { onState(true); setTimeout(() => onState(false), 50); } return { played: true }; };
    });
    const recited = () => p.evaluate(() => window.__recited.slice());
    const reset = () => p.evaluate(() => { window.__recited = []; document.querySelectorAll(".bottom-sheet-overlay, .word-sheet-overlay").forEach((x) => x.remove()); });
    const sheetOpen = () => p.evaluate(() => !!document.querySelector(".word-sheet"));
    const closeSheet = () => p.evaluate(() => { const b = document.querySelector(".word-sheet .btn-close"); if (b) b.click(); });
    const tapAt = async (loc) => { const b = await loc.boundingBox(); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
    const longPress = async (loc) => {
      const box = await loc.boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await p.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", clientX: x, clientY: y }));
      }, { x, y });
      await p.waitForTimeout(520);
      await p.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch", clientX: x, clientY: y }));
      }, { x, y });
    };
    const views = [
      ["mushaf", "#quran/112/1", ".mushaf-ar-text .mw"],
      ["meaning", "#quran/112/1", ".mv-w"],
      ["page", "#quran/112/1", ".pw"]
    ];
    for (const [mode, hash, sel] of views) {
      await p.evaluate(async ({ mode, hash }) => { const { state } = await import("/js/core/state.js"); state.readingMode = mode; location.hash = "#home"; await new Promise((r) => setTimeout(r, 50)); location.hash = hash; }, { mode, hash });
      await p.waitForSelector(sel);
      await p.waitForTimeout(600);
      const word = p.locator(sel).nth(1);
      await word.scrollIntoViewIfNeeded();
      // single tap → details sheet, no recitation
      await reset(); await tapAt(word); await p.waitForTimeout(600);
      assert(await sheetOpen(), `${mode}: single tap opens the word card`);
      assert.strictEqual((await recited()).length, 0, `${mode}: single tap does not recite`);
      await closeSheet(); await p.waitForTimeout(300);
      // double tap (a slower, 250 ms gap) → recite, no sheet
      await reset(); await tapAt(word); await p.waitForTimeout(250); await tapAt(word); await p.waitForTimeout(600);
      assert.strictEqual((await recited()).length, 1, `${mode}: double tap recites once`);
      assert(!(await sheetOpen()), `${mode}: double tap does not open the card`);
      // long press → recite
      await reset(); await longPress(word); await p.waitForTimeout(400);
      assert.strictEqual((await recited()).length, 1, `${mode}: long press recites`);
      assert(!(await sheetOpen()), `${mode}: long press does not open the card`);
      // the next normal tap still works (no click came after the long-press)
      await p.waitForTimeout(1600);
      await reset(); await tapAt(word); await p.waitForTimeout(600);
      assert(await sheetOpen(), `${mode}: tap after a long-press still works`);
      await closeSheet(); await p.waitForTimeout(300);
      console.log(`  PASS ${mode}: tap, double-tap, long-press, tap after long-press`);
    }
    // Words view: tap recites; long press recites
    await p.evaluate(async () => { const { state } = await import("/js/core/state.js"); state.readingMode = "wbw"; location.hash = "#home"; await new Promise((r) => setTimeout(r, 50)); location.hash = "#quran/112/1"; });
    await p.waitForSelector(".wbw-interlinear-tile");
    await reset(); await tapAt(p.locator(".wbw-interlinear-tile").first()); await p.waitForTimeout(400);
    assert.deepStrictEqual(await recited(), ["112:1:0"], "words: tap recites the word");
    await reset(); await longPress(p.locator(".wbw-interlinear-tile").nth(1)); await p.waitForTimeout(400);
    assert.deepStrictEqual(await recited(), ["112:1:1"], "words: long press recites once");
    console.log("  PASS words: tap and long-press recite");
    assert.deepStrictEqual(errors, [], "no page errors");
    console.log("✅ WORD GESTURE TESTS PASSED");
  } catch (e) {
    console.error("❌", e.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.kill();
  }
})();
