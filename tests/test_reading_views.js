// Meaning view, Page view, surah picker and kiosk entry point — browser checks.
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");
const assert = require("assert");
const PORT = 8099;
const root = path.join(__dirname, "..");

(async () => {
  const server = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 1200));
  const browser = await chromium.launch();
  const errors = [];
  try {
    // Phone
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(`http://localhost:${PORT}/#quran/18/1`);
    await p.waitForSelector(".phone-mode-switch [data-mode='meaning']");
    assert.strictEqual(await p.locator(".phone-mode-switch .mode-pill-btn").count(), 4, "4 reading modes");

    await p.locator(".phone-mode-switch [data-mode='meaning']").first().click();
    await p.waitForSelector(".mv-ayah");
    const a1 = p.locator("#mv-ayah-1");
    const nWords = await a1.locator(".mv-w").count();
    assert.ok(nWords > 3, "words shown whole");
    assert.strictEqual(await a1.locator(".mv-g").count(), nWords, "one meaning per word");
    for (let i = 0; i < nWords; i++) {
      const wc = await a1.locator(`.mv-w[data-w="${i}"]`).getAttribute("class");
      const gc = await a1.locator(`.mv-g[data-w="${i}"]`).getAttribute("class");
      assert.strictEqual(wc.match(/c\d/)[0], gc.match(/c\d/)[0], `word ${i} and its meaning share a colour`);
    }
    console.log("  PASS: Meaning view — whole words, matching colours");

    await p.locator(".qv-surah-btn").click();
    await p.fill(".sp-search", "mulk");
    assert.strictEqual(await p.locator(".sp-row:not([hidden])").count(), 1, "search filters to Al-Mulk");
    await p.locator(".sp-row:not([hidden])").click();
    await p.waitForFunction(() => location.hash === "#quran/67/1");
    console.log("  PASS: surah picker search + jump");

    await p.locator(".qv-mode-switch [data-mode='page']").click();
    await p.waitForFunction(() => /Page 562 · Juz 29/.test((document.querySelector(".qv-page-meta") || {}).textContent || ""), null, { timeout: 15000 });
    await p.locator(".pv-btn[data-go='563']").click();
    await p.waitForFunction(() => location.hash === "#quran/67/13");
    await p.waitForFunction(() => /Page 563/.test((document.querySelector(".qv-page-meta") || {}).textContent || ""), null, { timeout: 15000 });
    console.log("  PASS: Page view — 604-page numbering and next page");
    for (const [c, sel] of [["tajweed", ".pv-text span[class*='tj-']"], ["meaning", ".pv-mw.c1"], ["parts", ".pv-page .morph-letter-prefix"]]) {
      await p.locator(`[data-colours='${c}']`).click();
      await p.waitForSelector(sel);
      assert.ok(await p.locator(sel).count() > 5, `page colours: ${c}`);
    }
    await p.locator("[data-colours='off']").click();
    await p.waitForSelector(".pv-colours-off");
    console.log("  PASS: Page view colours — Tajweed, Meaning, Word parts, Off");

    // Double-tap a word → recite it (own player); single tap → word details
    await p.evaluate(async () => { const m = await import("/js/core/audio.js"); window.__rec = [];
      m.audioManager.reciteWord = (s, a, i, cb) => { window.__rec.push([s, a, i]); return Promise.resolve({ played: true }); }; });
    await p.locator(".pw").nth(2).dblclick();
    await p.waitForTimeout(500);
    assert.strictEqual(await p.evaluate(() => window.__rec.length), 1, "double-tap recites the word");
    assert.strictEqual(await p.locator(".bottom-sheet-overlay.active").count(), 0, "double-tap does not open the sheet");
    await p.locator(".pw").nth(2).click();
    await p.waitForSelector(".bottom-sheet-overlay.active #word-hear-btn");
    await p.evaluate(() => document.querySelectorAll(".bottom-sheet-overlay").forEach((e) => e.remove()));
    console.log("  PASS: double-tap recites a word, single tap opens it (with Hear button)");

    await p.locator(".qv-mode-switch [data-mode='mushaf']").click();
    await p.waitForSelector("[data-surah-picker]");
    console.log("  PASS: back to Mushaf, surah name opens picker");

    // Kiosk
    const kctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const k = await kctx.newPage();
    k.on("pageerror", (e) => errors.push(e.message));
    await k.route("**/build-flag.js", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.BASEERAH_BUILD="kiosk";' }));
    await k.goto(`http://localhost:${PORT}/#home`);
    await k.waitForSelector(".tile-wide-wbw");
    assert.strictEqual(await k.locator(".tile-wide-wbw").getAttribute("data-nav"), "surahs", "kiosk tile opens surah list");
    await k.evaluate(() => { location.hash = "#quran/36/1"; });
    await k.waitForSelector(".mv-screen");
    console.log("  PASS: kiosk — surah list entry, Meaning view by default");

    assert.deepStrictEqual(errors, [], "no page errors");
    console.log("✅ READING VIEWS TESTS PASSED");
  } catch (e) {
    console.error("❌", e.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.kill();
  }
})();
