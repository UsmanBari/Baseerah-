// App updates wait for a safe moment, and a slow screen never replaces the current one.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import assert from "node:assert";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 8117;
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = `http://localhost:${PORT}/`;
const server = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1200));
const browser = await chromium.launch();
const errors = [];
const gone = (p) => p.waitForFunction(() => !document.querySelector(".bottom-sheet-overlay"));
const back = (p) => p.waitForTimeout(250); // the sheet's history entry is removed

try {
  // Updates: never while writing a note, applied on the next screen
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  await c.addInitScript(() => localStorage.setItem("baseerah_tip_word_recite", "1"));
  const u = await c.newPage();
  u.on("pageerror", (e) => errors.push(e.message));
  await u.goto(`${base}#quran/112/1`);
  await u.waitForSelector('[data-more-ayah="112:1"]');
  await u.locator('[data-more-ayah="112:1"]:visible').first().click();
  await u.click('[data-do="note"]');
  await u.fill("#note-text", "half written");
  await u.evaluate(() => { window.__same = true; const s = navigator.serviceWorker; s.dispatchEvent(new Event("controllerchange")); s.dispatchEvent(new Event("controllerchange")); });
  await u.waitForSelector(".toast-action");
  await u.waitForTimeout(500);
  assert.strictEqual(await u.inputValue("#note-text"), "half written", "the note is still there");
  await u.click(".note-form .hd-btn-primary");
  await gone(u); await back(u);
  await u.evaluate(() => { location.hash = "#surahs"; });
  await u.waitForFunction(() => !window.__same, null, { timeout: 8000 });
  await u.waitForSelector(".screen-surahs-v2");
  assert.strictEqual(await u.evaluate(() => location.hash), "#surahs");
  console.log("  PASS 1: updates wait for a safe moment");

  // A slow surah must not appear over the screen the person has already moved to
  let asked = 0;
  await c.route(/data\/surahs\/0?50\./, async (r) => { asked++; await new Promise((x) => setTimeout(x, 900)); await r.continue().catch(() => {}); });
  await u.evaluate(() => { location.hash = "#quran/50/1"; });
  await u.waitForTimeout(200);
  await u.evaluate(() => { location.hash = "#hadith"; });
  await u.waitForTimeout(2500);
  assert(asked > 0, "the slow load was exercised");
  assert.strictEqual(await u.locator(".screen-quran-v2").count(), 0, "a late reader does not replace the current screen");
  assert.strictEqual(await u.locator("#app-container .screen-hadith, #app-container .hd-book").count() > 0, true);
  await c.close();
  console.log("  PASS 2: a slow screen never replaces the current one");

  assert.deepStrictEqual(errors, []);
  console.log("PASS: safe updates");
} catch (e) {
  console.error("FAIL:", e.message, errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
