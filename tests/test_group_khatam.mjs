// Group Khatam on two phones that talk to the real server code (with an in-memory store),
// and app updates that wait for a safe moment.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import assert from "node:assert";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleKhatam } from "../netlify/functions/khatam.mjs";
import { mockKhatamStore } from "./khatam_mock.mjs";

const PORT = 8117;
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = `http://localhost:${PORT}/`;
const server = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: root, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1200));
const browser = await chromium.launch();
const store = mockKhatamStore();
const errors = [];
const SHOTS = process.env.SHOTS;

async function phone(ip) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  await ctx.addInitScript(() => localStorage.setItem("baseerah_tip_word_recite", "1"));
  await ctx.route("**/.netlify/functions/khatam", async (r) => {
    const res = await handleKhatam(new Request("https://x.test/f", { method: "POST", body: r.request().postData() }), { ip }, { store });
    await r.fulfill({ status: res.status, contentType: "application/json", body: await res.text() });
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  return { ctx, p, shot: (n) => SHOTS && p.waitForTimeout(500).then(() => p.screenshot({ path: `${SHOTS}/kh-${n}.png` })) };
}
const gone = (p) => p.waitForFunction(() => !document.querySelector(".bottom-sheet-overlay"));
const back = (p) => p.waitForTimeout(250); // the sheet's history entry is removed

try {
  const ali = await phone("1.1.1.1"), bilal = await phone("2.2.2.2");
  const a = ali.p, b = bilal.p;

  // Ali starts a khatam from Home
  await a.goto(`${base}#home`);
  await a.click(".home-khatam");
  await a.waitForSelector(".kh-steps");
  await ali.shot("intro");
  await a.click("#kh-create");
  await a.fill("#kh-title", "Family <i>khatam</i>");
  await a.fill("#kh-by", "Ali");
  await a.locator(".kh-days label", { hasText: "30 days" }).click();
  await ali.shot("create");
  await a.click(".kh-form .kh-primary");
  await a.waitForSelector(".kh-hero");
  assert.strictEqual(await a.textContent(".kh-hero h2"), "Family <i>khatam</i>", "names are text, never HTML");
  const code = (await a.evaluate(() => location.hash)).split("/")[1];
  assert.match(code, /^[A-Z2-9]{8}$/);
  // The invite opens by itself; the WhatsApp link carries the code
  await a.waitForSelector(".kh-wa");
  assert(decodeURIComponent(await a.getAttribute(".kh-wa", "href")).includes(`https://basseerah.netlify.app/#khatam/${code}`));
  await ali.shot("share");
  await a.goBack(); await gone(a); await back(a);
  assert.strictEqual(await a.evaluate(() => location.hash), `#khatam/${code}`, "Back closes the invite only");
  await a.click('[data-juz="1"]');
  await a.click(".kh-form .kh-primary"); // name is remembered
  await gone(a);
  await a.waitForSelector('[data-juz="1"].is-mine');

  // Bilal opens the link and takes a juz; wrong codes are explained
  await b.goto(`${base}#khatam/${code}`);
  await b.waitForSelector('[data-juz="1"].is-taken:not(.is-mine)');
  await b.click('[data-juz="5"]');
  await b.fill("#kh-who", "Bilal");
  await bilal.shot("take");
  // Ali takes juz 5 first
  await a.click('[data-juz="5"]'); await a.click(".kh-form .kh-primary"); await gone(a);
  await b.click(".kh-form .kh-primary");
  await b.waitForFunction(() => /just took/.test(document.querySelector(".kh-error")?.textContent || ""));
  assert(await b.locator('[data-juz="5"].is-taken').count(), "the list behind is already up to date");
  await b.click(".bottom-sheet .btn-close"); await gone(b); await back(b);
  await b.click('[data-juz="6"]'); await b.fill("#kh-who", "Bilal"); await b.click(".kh-form .kh-primary"); await gone(b); await back(b);
  await b.click('[data-juz="1"]');
  assert.strictEqual(await b.locator('[data-do="done"]').count(), 0, "cannot change someone else's juz");
  await b.click(".bottom-sheet .btn-close"); await gone(b); await back(b);
  await b.click("[data-read]");
  await b.waitForFunction(() => location.hash === "#quran/4/148", null, { timeout: 5000 });
  await b.goBack();
  await b.waitForSelector('[data-juz="6"].is-mine');
  await b.click('[data-juz="6"]'); await b.click('[data-do="done"]'); await gone(b);
  await b.waitForSelector('[data-juz="6"].is-done.is-mine');
  await bilal.shot("one");
  console.log("  PASS 1: start, share, join, take, read, mark as read");

  // Ali sees it after returning to the app; it shows on Home; it opens offline
  await a.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await a.waitForSelector('[data-juz="6"].is-done');
  await a.evaluate(() => { location.hash = "#home"; });
  await a.waitForSelector(".home-khatam .kh-ring");
  assert(/juz 1/.test(await a.textContent(".home-khatam small")));
  await a.locator(".home-khatam").scrollIntoViewIfNeeded(); await ali.shot("home");
  await ali.ctx.unroute("**/.netlify/functions/khatam");
  await ali.ctx.route("**/.netlify/functions/khatam", (r) => r.abort());
  await a.click(".home-khatam");
  await a.waitForSelector(".kh-note");
  assert(await a.locator('[data-juz="6"].is-done').count(), "last copy is shown offline");
  await a.click('[data-juz="1"]'); await a.click('[data-do="done"]');
  await a.waitForFunction(() => /internet/.test(document.querySelector(".bottom-sheet .kh-error")?.textContent || ""));
  console.log("  PASS 2: updates, Home row, offline");

  // Finish everything on the server; Bilal sees the finished state
  const rec = JSON.parse(store.m.get(code).data);
  rec.juz = rec.juz.map((j) => ({ ...(j || { n: "Sara", m: "x" }), d: 1 })); rec.updated++;
  await store.set(code, JSON.stringify(rec));
  await b.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await b.waitForFunction(() => /all 30 juz are read/.test(document.querySelector(".kh-hero")?.textContent || ""));
  await bilal.shot("done");
  await b.evaluate(() => { document.querySelector("[data-back]").click(); });
  await b.waitForSelector(".kh-card");
  await b.fill("#kh-code", "nope"); await b.click(".kh-join button");
  assert(/not right/.test(await b.textContent("#kh-join-msg")));
  await b.fill("#kh-code", `https://basseerah.netlify.app/#khatam/${code}`); await b.click(".kh-join button");
  await b.waitForSelector(".kh-hero");
  // Deleted by the starter: explained, and gone from the list
  await store.delete(code);
  await b.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await b.waitForFunction(() => /does not exist/.test(document.querySelector(".kh-main").textContent));
  assert.strictEqual(await b.evaluate(() => JSON.parse(localStorage.getItem("baseerah_khatams")).length), 0);
  console.log("  PASS 3: finished, codes, deleted");

  // Backup carries the membership to a new phone, but never replaces one already there
  const moved = await a.evaluate(async () => {
    const { Storage } = await import("/js/core/storage.js");
    const backup = Storage.exportBackup();
    const old = localStorage.getItem("baseerah_khatam_key");
    ["baseerah_khatams", "baseerah_khatam_key", "baseerah_khatam_name"].forEach((k) => localStorage.removeItem(k));
    Storage.importBackup(backup);
    const same = localStorage.getItem("baseerah_khatam_key") === old;
    Storage.importBackup({ ...backup, khatam: { ...backup.khatam, key: "f".repeat(32) } });
    return same && localStorage.getItem("baseerah_khatam_key") === old;
  });
  assert(moved);
  await ali.ctx.close(); await bilal.ctx.close();
  console.log("  PASS 4: backup");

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
  console.log("  PASS 5: updates wait for a safe moment");

  const k = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await k.route("**/build-flag.js", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.BASEERAH_BUILD="kiosk";' }));
  const kp = await k.newPage();
  await kp.goto(`${base}#khatam`);
  await kp.waitForFunction(() => location.hash === "#home");
  assert.strictEqual(await kp.locator(".home-khatam").count(), 0);
  console.log("  PASS 6: not on the kiosk");
  assert.deepStrictEqual(errors, []);
  console.log("PASS: Group Khatam");
} catch (e) {
  console.error("FAIL:", e.message, errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
