// Bottom bar, Search (Quran + Hadith), Saved, notes, recite and compare,
// and what every sheet must do: Back closes it, pull down closes it, focus returns.
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");
const assert = require("assert");
const PORT = 8113;
const root = path.join(__dirname, "..");
const URL0 = `http://localhost:${PORT}/`;

(async () => {
  const server = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 1200));
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, permissions: ["microphone"] });
    await ctx.addInitScript(() => localStorage.setItem("baseerah_tip_word_recite", "1"));
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    const hash = () => p.evaluate(() => location.hash);
    const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(500); };

    // 1. Bottom bar
    await p.goto(`${URL0}#home`);
    await p.waitForSelector(".bottom-nav");
    for (const [tab, h] of [["quran", "#surahs"], ["search", "#search"], ["hadith", "#hadith"], ["namaz", "#namaz"], ["home", "#home"]]) {
      await p.click(`.bn-item[data-tab="${tab}"]`);
      await p.waitForTimeout(350);
      assert.strictEqual(await hash(), h);
      assert.strictEqual(await p.getAttribute(`.bn-item[data-tab="${tab}"]`, "aria-current"), "page");
    }
    await go("#quran/1/1");
    assert(!(await p.isVisible(".bottom-nav")), "no bar while reading");
    await go("#namaz");
    await p.waitForSelector(".steps-overview-row");
    await p.click(".steps-overview-row >> nth=0");
    await p.waitForTimeout(500);
    await p.waitForSelector(".step-nav-footer");
    assert(!(await p.isVisible(".bottom-nav")), "no bar over a Namaz step's own buttons");
    console.log("  PASS 1: bottom bar");

    // 2. Search: names, references, words late in a long ayah, Arabic spelling, highlighting
    const search = async (q) => { await go("#home"); await go(`#search/${encodeURIComponent(q)}`); await p.waitForTimeout(700); };
    await search("yaseen");
    assert.strictEqual(await p.getAttribute(".sr-surah >> nth=0", "data-open"), "quran/36/1");
    await search("baqarah 255");
    assert.strictEqual(await p.getAttribute(".sr-goto", "data-open"), "quran/2/255");
    await search("Bukhari 13");
    assert.strictEqual(await p.getAttribute(".sr-goto", "data-open"), "hadith/bukhari/n/13");
    await search("do not despair"); // 39:53 has it well past the start of the ayah
    await p.waitForSelector('.sr-ayah[data-open="quran/39/53"] mark');
    await search("العالمين");
    assert((await p.locator(".sr-ayah").count()) > 5, "Arabic search");
    await p.waitForFunction(() => { const e = document.querySelector(".sr-ayah-ar"); return e && e.textContent.trim().length > 5; });
    assert(!(await p.evaluate(() => /[\uE000-\uF8FF]/.test(document.querySelector(".sr-main").textContent))), "no stray end-of-ayah glyphs");
    await search("zzqqxx");
    await p.waitForSelector(".sr-empty");
    await p.evaluate(() => { document.querySelector("#sr-input").value = "<img src=x onerror=window.__x=1>"; document.querySelector("#sr-input").dispatchEvent(new Event("input", { bubbles: true })); });
    await p.waitForTimeout(500);
    assert(!(await p.evaluate(() => window.__x)), "typed text is never treated as HTML");
    // Back from a result returns to the results; the search is remembered.
    await search("patience");
    await p.click(".sr-ayah >> nth=0");
    await p.waitForTimeout(700);
    assert(/^#quran\//.test(await hash()));
    await p.goBack();
    await p.waitForTimeout(700);
    assert.strictEqual(await hash(), "#search/patience");
    assert.strictEqual(await p.inputValue("#sr-input"), "patience");
    await p.click(".sr-clear");
    await p.waitForSelector('.sr-recent [data-q="patience"]');
    console.log("  PASS 2: Quran search");

    // 3. Hadith search over both books
    await search("neighbour");
    await p.click("[data-to-hadith]");
    await p.waitForSelector(".sr-hadith mark", { timeout: 60000 });
    assert.strictEqual(await p.getAttribute("#sr-tab-hadith", "aria-selected"), "true");
    assert(/^#search\/neighbour\/hadith$/.test(await hash()));
    const books = await p.evaluate(() => [...new Set([...document.querySelectorAll(".sr-hadith")].map((x) => x.dataset.open.split("/")[1]))]);
    assert(books.length === 2, "both books (Bukhari writes neighbor, Muslim neighbour)");
    console.log("  PASS 3: Hadith search");

    // 4. Notes: write, shown under the ayah, listed in Saved, removed with Undo, kept in the backup
    await p.evaluate(async () => { const { state } = await import("/js/core/state.js"); state.readingMode = "mushaf"; });
    await go("#quran/112/1");
    await p.waitForSelector('[data-more-ayah="112:1"]');
    const openMore = async () => { await p.locator('[data-more-ayah="112:1"]:visible').first().click(); await p.waitForSelector('[data-do="note"]'); };
    await openMore();
    await p.click('[data-do="note"]');
    await p.fill("#note-text", "Read this <b>daily</b>");
    await p.click(".note-form .hd-btn-primary");
    await p.waitForSelector(".ayah-note");
    assert.strictEqual((await p.textContent(".ayah-note span")).trim(), "Read this <b>daily</b>", "note shown as typed, not as HTML");
    const backup = await p.evaluate(async () => { const { Storage } = await import("/js/core/storage.js"); return Storage.exportBackup(); });
    assert.strictEqual(backup.notes["112:1"].text, "Read this <b>daily</b>");
    await go("#saved/notes");
    assert.strictEqual(await p.locator(".sv-item").count(), 1);
    await p.click(".sv-del");
    await p.waitForSelector(".sr-empty");
    await p.click(".toast-action");
    await p.waitForSelector(".sv-item");
    const restored = await p.evaluate(async (b) => {
      const { Storage } = await import("/js/core/storage.js");
      Storage.setNote(112, 1, "");
      const r = Storage.importBackup({ ...b, savedHadith: [{ b: "bukhari", c: 2, n: 13, p: "x" }, { b: "evil", c: 1, n: 1 }] });
      return { ok: r.ok, note: Storage.getNote(112, 1).text, hadith: Storage.getSavedHadith().length };
    }, backup);
    assert.deepStrictEqual(restored, { ok: true, note: "Read this <b>daily</b>", hadith: 1 });
    console.log("  PASS 4: notes, Saved, undo, backup");

    // 5. Sheets: Back closes the sheet and stays on the page; closing with X leaves no extra step in history
    await go("#home");
    await go("#quran/112/1");
    await openMore();
    await p.waitForTimeout(150);
    await p.goBack();
    await p.waitForTimeout(300);
    assert.strictEqual(await p.locator(".bottom-sheet-overlay").count(), 0, "Back closes the sheet");
    assert(/^#quran\/112/.test(await hash()), "and stays on the ayah");
    await openMore();
    await p.click(".bottom-sheet-overlay .btn-close");
    await p.waitForTimeout(400);
    await p.goBack();
    await p.waitForTimeout(500);
    assert.strictEqual(await hash(), "#home", "one Back leaves the page once the sheet was closed");
    // One sheet opening another, then Back
    await go("#quran/112/1");
    await openMore();
    await p.click('[data-do="note"]');
    await p.waitForSelector("#note-text");
    await p.waitForTimeout(200);
    await p.goBack();
    await p.waitForTimeout(300);
    assert.strictEqual(await p.locator(".bottom-sheet-overlay").count(), 0);
    assert(/^#quran\/112/.test(await hash()));
    // Pull down
    await openMore();
    await p.waitForTimeout(600); // the sheet has finished sliding up
    const box = await p.locator(".bottom-sheet").boundingBox();
    const cdp = await ctx.newCDPSession(p);
    const x = box.x + 60, y = box.y + 24;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 10; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + i * 20 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.waitForTimeout(500);
    assert.strictEqual(await p.locator(".bottom-sheet-overlay").count(), 0, "pulling down closes the sheet");
    // A link inside a sheet: Back goes to the page it was opened from
    await openMore();
    await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Tab");
    assert(await p.evaluate(() => !!document.activeElement.closest(".bottom-sheet")), "Tab stays inside the sheet");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(300);
    await go("#home");
    await go("#namaz/recite");
    await p.waitForSelector(".hadith-ref-link");
    await p.locator(".hadith-ref-link:visible").first().click();
    await p.waitForSelector(".hadith-sheet-open");
    await p.click(".hadith-sheet-open");
    await p.waitForTimeout(700);
    assert(/^#hadith\//.test(await hash()));
    await p.goBack();
    await p.waitForTimeout(600);
    assert.strictEqual(await hash(), "#namaz/recite");
    await p.goBack();
    await p.waitForTimeout(600);
    assert.strictEqual(await hash(), "#home", "no leftover step in history");
    await go("#quran/112/1");
    await p.waitForSelector('[data-more-ayah="112:1"]');
    console.log("  PASS 5: sheets behave like a native app");

    // 6. Recite and compare (with Chromium's fake microphone)
    await openMore();
    await p.click('[data-do="recite"]');
    await p.waitForSelector(".recite-mic");
    assert(await p.isDisabled('[data-play-what="me"]'));
    await p.click(".recite-mic");
    await p.waitForSelector(".recite-mic.is-recording");
    await p.waitForTimeout(1200);
    await p.click(".recite-mic");
    await p.waitForSelector('[data-play-what="me"]:not([disabled])');
    await p.click('[data-play-what="me"]');
    await p.waitForSelector('[data-play-what="me"].is-on');
    // Closing while recording releases the microphone
    await p.evaluate(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async (c) => (window.__stream = await g(c)); });
    await p.click('[data-play-what="me"]');
    await p.click(".recite-mic");
    await p.waitForSelector(".recite-mic.is-recording");
    await p.goBack();
    await p.waitForTimeout(400);
    assert(await p.evaluate(() => window.__stream.getTracks().every((x) => x.readyState === "ended")), "microphone is off after closing");
    await ctx.close();
    console.log("  PASS 6: recite and compare");

    // 7. Kiosk: search works, nothing personal appears
    const k = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
    await k.route("**/build-flag.js", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.BASEERAH_BUILD="kiosk";' }));
    const kp = await k.newPage();
    kp.on("pageerror", (e) => errors.push(e.message));
    await kp.goto(`${URL0}#search/mercy`);
    await kp.waitForSelector(".sr-ayah");
    assert.strictEqual(await kp.locator(".bottom-nav").count(), 0);
    await kp.evaluate(() => { location.hash = "#saved"; });
    await kp.waitForTimeout(600);
    assert.strictEqual(await kp.evaluate(() => location.hash), "#home");
    await kp.evaluate(() => { location.hash = "#quran/112/1"; });
    await kp.waitForTimeout(900);
    assert.strictEqual(await kp.locator(".btn-ayah-more").count(), 0, "no notes or recording on the kiosk");
    await k.close();
    console.log("  PASS 7: kiosk");
    assert.deepStrictEqual(errors, []);
    console.log("PASS: app experience");
  } catch (e) {
    console.error("FAIL:", e.message, errors);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.kill();
  }
})();
