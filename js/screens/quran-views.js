/* Baseerah — extra Quran reading views
   - Meaning view ("Aasan" style): every word in its own colour, and the same
     colour on its literal meaning underneath, then the full translation.
     Whole words only (no splitting into parts).
   - Page view: the standard 604-page Mushaf page, like printed Quran apps.
   - Surah picker: tap the surah name in any view to jump to another surah.
   Quran text is only ever read from data/surahs (never typed here). */

import { state } from "../core/state.js";
import { router } from "../core/router.js";
import { t } from "../core/i18n.js";
import { Storage } from "../core/storage.js";
import { Integrity } from "../core/integrity.js";
import { audioManager } from "../core/audio.js";
import { UIComponents } from "../ui/components.js";
import { Icons } from "../ui/icons.js";
import { moreButton, noteSlot, wireAyahMore } from "../ui/ayah-sheet.js";
import { renderArabicWordHtml, getMorphology } from "../core/morphology.js";

const pad3 = (n) => String(n).padStart(3, "0");
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ── Word taps: one tap = details, double-tap / long-press = hear the word ── */

let _tapKey = null, _tapTimer = null;
const DOUBLE_TAP_MS = 340;
/** Identity of a word that survives re-renders (surah:ayah:word when known). */
function tapKey(el) {
  const blk = el.closest("[data-ayah], [data-ayah-num], .pv-ayah, [data-a]");
  const ay = blk ? (blk.getAttribute("data-ayah") || blk.getAttribute("data-ayah-num") || blk.getAttribute("data-a") || "") : "";
  const s = blk ? (blk.getAttribute("data-s") || "") : "";
  return `${s}:${ay}:${el.getAttribute("data-w") || el.getAttribute("data-word-idx") || ""}`;
}
/** Call on every word click. Waits briefly to see if a second tap follows. */
export function wordTap(el, single, double) {
  if (audioManager.isPlayingAyah) { clearTimeout(_tapTimer); _tapTimer = null; _tapKey = null; single(); return; }
  const key = tapKey(el);
  if (_tapKey === key && _tapTimer) { clearTimeout(_tapTimer); _tapTimer = null; _tapKey = null; double(); return; }
  clearTimeout(_tapTimer);
  _tapKey = key;
  _tapTimer = setTimeout(() => { _tapTimer = null; _tapKey = null; single(); }, DOUBLE_TAP_MS);
}

/** Recite one word and make it glow while it plays. */
export function reciteWordGlow(sNum, ayahNum, idx, el) {
  showRecitHintOnce(true);
  const glow = (on) => { if (el && el.isConnected) el.classList.toggle("is-word-playing", on); };
  return audioManager.reciteWord(sNum, ayahNum, idx, glow).then((r) => {
    if (r && r.reason === "mosque_mute_active") UIComponents.showToast(state.lang === "ur" ? "آواز بند ہے — احترامِ مسجد موڈ" : "Audio is muted — Mosque Respect Mode");
    else if (r && !r.played) UIComponents.showToast(t("wordAudioOffline", state.lang));
    return r;
  });
}

/** Long-press a word (phones) to hear it. resolve(el) → [surah, ayah, idx] or null. */
export function bindLongPressRecite(root, selector, resolve) {
  if (!root) return;
  let timer = null, x0 = 0, y0 = 0, firedAt = 0;
  root.addEventListener("pointerdown", (e) => {
    const el = e.target.closest(selector);
    if (!el || e.pointerType === "mouse") return;
    x0 = e.clientX; y0 = e.clientY;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const args = resolve(el);
      if (!args) return;
      firedAt = Date.now();
      clearTimeout(_tapTimer); _tapTimer = null; _tapKey = null;
      if (navigator.vibrate) { try { navigator.vibrate(12); } catch (err) { /* ignore */ } }
      reciteWordGlow(args[0], args[1], args[2], el);
    }, 420);
  }, { passive: true });
  const cancel = () => { clearTimeout(timer); timer = null; };
  root.addEventListener("pointerup", cancel, { passive: true });
  root.addEventListener("pointercancel", cancel, { passive: true });
  root.addEventListener("pointermove", (e) => { if (timer && (Math.abs(e.clientX - x0) > 16 || Math.abs(e.clientY - y0) > 16)) cancel(); }, { passive: true });
  root.addEventListener("contextmenu", (e) => { if (e.target.closest(selector)) e.preventDefault(); });
  // Swallow only the click that comes straight after a long-press (some phones
  // send one, some don't), so the next normal tap always works.
  root.addEventListener("click", (e) => {
    if (!firedAt || Date.now() - firedAt > 1500 || !e.target.closest(selector)) return;
    firedAt = 0;
    e.stopImmediatePropagation(); e.preventDefault();
  }, true);
}

/** First time in a reading view: a one-line tip. */
export function showRecitHintOnce(used = false) {
  try {
    const k = "baseerah_tip_word_recite";
    if (used) { localStorage.setItem(k, "1"); return; }
    if (localStorage.getItem(k)) return;
    localStorage.setItem(k, "1");
    setTimeout(() => {
      // Not over an open word card or dialog: show it another time instead.
      if (document.querySelector(".bottom-sheet-overlay, .modal-overlay")) { localStorage.removeItem(k); return; }
      UIComponents.showToast(t("tipDoubleTapWord", state.lang));
    }, 900);
  } catch (e) { /* storage blocked */ }
}

/* ── Data loading ─────────────────────────────────────────────────────── */

/** Load one surah (integrity-checked, with word parts/roots attached). */
export async function loadSurahData(sNum) {
  const cached = state.surahCache.get(sNum);
  if (cached) return cached;
  const resp = await fetch(`data/surahs/${pad3(sNum)}.js`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const text = await resp.text();
  const verify = await Integrity.verifySurahFile(sNum, text);
  if (!verify.valid) throw new Error("Integrity check failed");
  const data = JSON.parse(text.replace(/^window\.BASEERAH_SURAH\s*=\s*/, "").replace(/;\s*$/, ""));
  try {
    const mr = await fetch(`data/morph/${pad3(sNum)}.json`);
    if (mr.ok) {
      const morph = await mr.json();
      data.ayahs.forEach((a) => (a.words || []).forEach((w, i) => {
        const m = morph[`${a.number}:${i + 1}`];
        if (m) { w.sp = [m[0], m[1]]; if (m[2]) w.rt = m[2]; } else { w.sp = null; }
      }));
    }
  } catch (e) { /* optional */ }
  state.surahCache.set(sNum, data);
  return data;
}

let _pages = null;
async function loadPages() {
  if (!_pages) _pages = fetch("data/pages.json").then((r) => r.json()).catch(() => { _pages = null; return null; });
  return _pages;
}

/** Page (1..604) that holds surah:ayah. */
function pageOf(pages, s, a) {
  let lo = 0, hi = pages.p.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const [ps, pa] = pages.p[mid];
    if (ps < s || (ps === s && pa <= a)) lo = mid; else hi = mid - 1;
  }
  return lo + 1;
}

function surahIndex() {
  return window.BASEERAH_INDEX || [];
}

/* ── Shared header: back · surah name ▾ · play, then the 4 view modes ─── */

export const READING_MODES = ["mushaf", "wbw", "meaning", "page"];

export function modeSwitchHtml(active) {
  const label = (m) => t({ mushaf: "modeShortMushaf", wbw: "modeShortWbw", meaning: "modeShortMeaning", page: "modeShortPage" }[m], state.lang);
  return `
    <div class="phone-mode-switch mode-pill-toggle segmented-control qv-mode-switch" role="group" aria-label="${t("readingModeLabel", state.lang)}">
      ${READING_MODES.map((m) => `<button type="button" class="mode-pill-btn ${m === active ? "active" : ""}" data-mode="${m}" aria-pressed="${m === active}">${label(m)}</button>`).join("")}
    </div>`;
}

function headerHtml(surahData, mode, extra = "") {
  return `
    <header class="qv-header">
      <button type="button" class="qv-icon-btn" data-qv-back aria-label="${t("back", state.lang) || "Back"}">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
      </button>
      <button type="button" class="qv-surah-btn" data-surah-picker aria-haspopup="dialog"><span class="sr-only">${t("chooseSurah", state.lang)}: </span>
        <span class="qv-surah-en">${esc(surahData.nameEn)}</span>
        <span class="qv-surah-ar" lang="ar" dir="rtl">${esc(surahData.nameAr)}</span>
        <svg class="qv-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
      </button>
      ${extra}
    </header>
    ${modeSwitchHtml(mode)}`;
}

function wireHeader(container, rerender) {
  container.querySelectorAll("[data-qv-back]").forEach((b) => b.addEventListener("click", () => router.navigate("home")));
  container.querySelectorAll("[data-surah-picker]").forEach((b) => b.addEventListener("click", () => openSurahPicker()));
  container.querySelectorAll(".qv-mode-switch .mode-pill-btn").forEach((btn) => btn.addEventListener("click", () => {
    state.readingMode = btn.getAttribute("data-mode");
    router.resolveRoute(); // re-open this ayah in the chosen view
  }));
}

/* ── Surah picker (bottom sheet with search) ──────────────────────────── */

export function openSurahPicker() {
  const list = surahIndex();
  const sheet = document.createElement("div");
  sheet.className = "bottom-sheet-overlay active surah-picker-overlay";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-label", t("chooseSurah", state.lang));
  const cur = Number((location.hash.match(/#quran\/(\d+)/) || [])[1] || 0);
  const row = (s) => `
    <button type="button" class="sp-row ${s.number === cur ? "is-current" : ""}" data-s="${s.number}">
      <span class="sp-num">${s.number}</span>
      <span class="sp-names"><span class="sp-en">${esc(s.nameEn)}</span><span class="sp-meta">${s.ayahCount ? `${s.ayahCount} ${t("ayahsWord", state.lang)}` : ""}</span></span>
      <span class="sp-ar" lang="ar" dir="rtl">${esc(s.nameAr)}</span>
    </button>`;
  sheet.innerHTML = `
    <div class="bottom-sheet surah-picker-sheet">
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="sp-head">
        <h3>${t("chooseSurah", state.lang)}</h3>
        <button type="button" class="btn-close" aria-label="${t("close", state.lang) || "Close"}">✕</button>
      </div>
      <input type="search" class="sp-search" placeholder="${t("surahSearchPlaceholder", state.lang)}" aria-label="${t("surahSearchPlaceholder", state.lang)}" inputmode="search">
      <div class="sp-list">${list.map(row).join("")}</div>
    </div>`;
  const close = () => { sheet.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) close(); });
  sheet.querySelector(".btn-close").addEventListener("click", close);
  const listEl = sheet.querySelector(".sp-list");
  listEl.addEventListener("click", (e) => {
    const b = e.target.closest(".sp-row");
    if (!b) return;
    close();
    router.navigate(`quran/${b.getAttribute("data-s")}/1`);
  });
  const search = sheet.querySelector(".sp-search");
  search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase().replace(/[-'\s]/g, "");
    listEl.querySelectorAll(".sp-row").forEach((r) => {
      const s = list[Number(r.getAttribute("data-s")) - 1];
      const hay = `${s.number} ${s.nameEn} ${s.nameAr} ${s.nameMeaning || ""}`.toLowerCase().replace(/[-'\s]/g, "");
      r.hidden = q && !hay.includes(q);
    });
  });
  document.body.appendChild(sheet);
  const curRow = listEl.querySelector(".is-current");
  if (curRow) curRow.scrollIntoView({ block: "center" });
  setTimeout(() => search.focus({ preventScroll: true }), 50);
}

/* ── Meaning view ─────────────────────────────────────────────────────── */

const cleanWord = (ar) => String(ar || "").replace(/\s+[ۖ-ۭ-]+/g, "").trim();
const cleanGloss = (g) => String(g || "").replace(/\s+/g, " ").trim();


/* ---------- Recitation bar (Meaning and Page views) ----------
 * Always there at the bottom: play / pause, previous / next ayah, stop.
 * Every ayah play button in the view toggles too, so recitation can always be stopped. */
function mountRecitationBar(container, { sNum, totalAyahs, startAyah, getWords, nameEn, nameAr, onAyah }) {
  const screen = container.querySelector(".qv-screen");
  if (!screen) return () => {};
  const isUr = state.lang === "ur";
  const bar = document.createElement("div");
  bar.className = "qv-player";
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", t("recitationBar", state.lang));
  bar.innerHTML = `
    <button type="button" class="qv-pl-btn qv-pl-step" data-pl="prev" aria-label="${t("prevAyah", state.lang)}">${Icons.skipBack(18)}</button>
    <button type="button" class="qv-pl-btn qv-pl-main" data-pl="toggle" aria-label="${t("playAyah", state.lang)}">${Icons.play(24)}</button>
    <button type="button" class="qv-pl-btn qv-pl-step" data-pl="next" aria-label="${t("nextAyah", state.lang)}">${Icons.skipFwd(18)}</button>
    <span class="qv-pl-meta"><strong class="qv-pl-title"></strong><small class="qv-pl-sub"></small></span>
    <button type="button" class="qv-pl-btn qv-pl-stop" data-pl="stop" aria-label="${t("stopRecitation", state.lang)}">${Icons.close(18)}<span>${t("stopWord", state.lang)}</span></button>`;
  screen.appendChild(bar);
  screen.classList.add("has-qv-player");

  const mine = () => audioManager.currentSurah === sNum && !!audioManager.currentAudio;
  const update = () => {
    if (!bar.isConnected) return;
    const active = mine();
    const playing = active && audioManager.isPlayingAyah;
    const ay = active ? audioManager.currentAyah : startAyah();
    bar.classList.toggle("is-active", active);
    bar.classList.toggle("is-playing", playing);
    const main = bar.querySelector("[data-pl='toggle']");
    main.innerHTML = playing ? Icons.pause(24) : Icons.play(24);
    main.setAttribute("aria-label", t(playing ? "pauseAyah" : "playAyah", state.lang));
    bar.querySelector(".qv-pl-title").textContent = `${isUr ? nameAr : nameEn} · ${t("ayahWord", state.lang)} ${ay}`;
    bar.querySelector(".qv-pl-sub").textContent = playing ? t("reciting", state.lang) : active ? t("pausedWord", state.lang) : t("tapToListen", state.lang);
    // Per-ayah buttons (Meaning view) show pause on the ayah being recited.
    container.querySelectorAll("[data-play]").forEach((b) => {
      const on = playing && Number(b.getAttribute("data-play")) === audioManager.currentAyah;
      b.classList.toggle("is-playing", on);
      b.innerHTML = on ? Icons.pause(18) : Icons.play(18);
      b.setAttribute("aria-label", t(on ? "pauseAyah" : "playAyah", state.lang));
    });
  };

  const start = (ayah) => {
    if (audioManager.isMuted && audioManager.isMuted()) { UIComponents.showToast(t("mosqueMutedNotice", state.lang)); return; }
    audioManager.playSurah(sNum, ayah, totalAyahs, { getWords });
  };
  /** Play/pause one ayah: pause it if it is the one playing, resume it if paused, else start there. */
  const toggleAyah = (ayah) => {
    if (mine() && audioManager.currentAyah === ayah) {
      if (audioManager.isPlayingAyah) audioManager.pause();
      else audioManager.resume();
    } else start(ayah);
    update();
  };
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pl]");
    if (!b) return;
    const act = b.getAttribute("data-pl");
    if (act === "toggle") {
      if (mine()) { if (audioManager.isPlayingAyah) audioManager.pause(); else audioManager.resume(); }
      else start(startAyah());
    } else if (act === "stop") audioManager.stop();
    else if (act === "next" && mine()) audioManager.playNext();
    else if (act === "prev" && mine()) audioManager.playPrevious();
    update();
  });

  audioManager.onStateChange = () => update();
  audioManager.onAyahChange = (s, a) => {
    if (s === sNum && onAyah) onAyah(a);
    setTimeout(update, 0);
  };
  update();
  return toggleAyah;
}

export async function renderMeaningView(container, surahData, sNum, aNum) {
  const glossLang = state.settings.meaningGloss || (state.meaningDisplay === "en" ? "en" : "ur");
  const showFull = true;
  const tajweedOn = state.settings.meaningTajweed === true;
  const ayahHtml = (a) => {
    const words = a.words || [];
    const ar = words.map((w, i) => `<button type="button" class="mv-w c${i % 2}" data-w="${i}" lang="ar">${tajweedOn && w.arTajweed ? w.arTajweed : esc(cleanWord(w.ar))}</button>`).join(" ");
    const gl = words.map((w, i) => `<span class="mv-g c${i % 2}" data-w="${i}">${esc(cleanGloss(w[glossLang]))}</span>`).join(glossLang === "ur" ? " " : " · ");
    const full = glossLang === "ur" ? a.ur : a.en;
    return `
      <article class="mv-ayah" id="mv-ayah-${a.number}" data-ayah="${a.number}">
        <div class="mv-top">
          <span class="mv-num">${sNum}:${a.number}</span>
          <span class="mv-actions">${state.isKiosk ? "" : moreButton(sNum, a.number, "mv-more")}
          <button type="button" class="mv-play" data-play="${a.number}" aria-label="${t("playAyah", state.lang)}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
          </button></span>
        </div>
        <p class="mv-ar" dir="rtl">${ar}</p>
        <p class="mv-gloss ${glossLang}" dir="${glossLang === "ur" ? "rtl" : "ltr"}" lang="${glossLang}">${gl}</p>
        ${showFull && full ? `<p class="mv-full ${glossLang}" dir="${glossLang === "ur" ? "rtl" : "ltr"}" lang="${glossLang}">${esc(full).replace(/\[(\d+)\]/g, "")}</p>` : ""}
        ${noteSlot(sNum, a.number)}
      </article>`;
  };
  container.innerHTML = `
    <div class="screen active screen-quran qv-screen mv-screen ${tajweedOn ? "mv-tajweed" : ""}">
      ${headerHtml(surahData, "meaning")}
      <div class="mv-legend" dir="${state.lang === "ur" ? "rtl" : "ltr"}">
        <span>${t("meaningViewHint", state.lang)}</span>
        <button type="button" class="mv-tj-toggle ${tajweedOn ? "active" : ""}" data-mv-tajweed aria-pressed="${tajweedOn}">${t("tajweedToggle", state.lang)}</button>
        <div class="mv-lang mode-pill-toggle toggle-compact" role="group" aria-label="${t("meaningLanguage", state.lang)}">
          <button type="button" class="mode-pill-btn ${glossLang === "ur" ? "active" : ""}" data-gloss="ur">اردو</button>
          <button type="button" class="mode-pill-btn ${glossLang === "en" ? "active" : ""}" data-gloss="en">English</button>
        </div>
      </div>
      <main class="mv-list">
        ${surahData.number !== 1 && surahData.number !== 9 ? `<p class="mv-bismillah" lang="ar" dir="rtl">${esc(window.BASEERAH_BISMILLAH || "")}</p>` : ""}
        ${surahData.ayahs.map(ayahHtml).join("")}
      </main>
    </div>`;

  const rerender = () => renderMeaningViewRoute(container, sNum, aNum);
  if (!state.isKiosk) wireAyahMore(container.querySelector(".mv-list"), surahData);
  wireHeader(container, rerender);
  container.querySelectorAll("[data-mv-tajweed]").forEach((b) => b.addEventListener("click", () => {
    state.settings.meaningTajweed = !tajweedOn;
    Storage.saveSettings(state.settings);
    rerender();
  }));
  container.querySelectorAll("[data-gloss]").forEach((b) => b.addEventListener("click", () => {
    state.settings.meaningGloss = b.getAttribute("data-gloss");
    Storage.saveSettings(state.settings);
    rerender();
  }));
  container.querySelector(".mv-list").addEventListener("click", (e) => {
    const play = e.target.closest("[data-play]");
    if (play) {
      toggleAyah(Number(play.getAttribute("data-play")));
      return;
    }
    const wEl = e.target.closest(".mv-w");
    if (!wEl) return;
    const ayEl = wEl.closest(".mv-ayah");
    const ay = Number(ayEl.getAttribute("data-ayah"));
    const idx = Number(wEl.getAttribute("data-w"));
    const word = (surahData.ayahs[ay - 1].words || [])[idx];
    wordTap(wEl,
      () => { if (!audioManager.seekToWord(sNum, ay, idx) && word) UIComponents.showWordSheet({ word, surahNum: sNum, ayahNum: ay, wordIndex: idx, surahName: surahData.nameEn }); },
      () => reciteWordGlow(sNum, ay, idx, wEl));
  });
  bindLongPressRecite(container.querySelector(".mv-list"), ".mv-w", (el) => {
    const ayEl = el.closest(".mv-ayah");
    return ayEl ? [sNum, Number(ayEl.getAttribute("data-ayah")), Number(el.getAttribute("data-w"))] : null;
  });
  showRecitHintOnce();
  // Hover / focus a word → light up its meaning (and the reverse).
  const pair = (ayEl, idx, on) => ayEl.querySelectorAll(`[data-w="${idx}"]`).forEach((el) => el.classList.toggle("is-hot", on));
  ["mouseover", "mouseout", "focusin", "focusout"].forEach((ev) => container.querySelector(".mv-list").addEventListener(ev, (e) => {
    const el = e.target.closest("[data-w]");
    const ayEl = el && el.closest(".mv-ayah");
    if (ayEl) pair(ayEl, el.getAttribute("data-w"), ev === "mouseover" || ev === "focusin");
  }));
  // Recitation: highlight the word and its meaning together.
  let lit = [];
  audioManager.onWordHighlight = (idx) => {
    lit.forEach((el) => el.classList.remove("is-reciting"));
    lit = [];
    if (idx === null || idx === undefined || audioManager.currentSurah !== sNum) return;
    const ayEl = container.querySelector(`#mv-ayah-${audioManager.currentAyah}`);
    if (!ayEl) return;
    lit = [...ayEl.querySelectorAll(`[data-w="${idx}"]`)];
    lit.forEach((el) => el.classList.add("is-reciting"));
  };
  // Which ayah is on screen now: where "Play" in the bar starts from.
  let seenAyah = aNum || 1;
  const toggleAyah = mountRecitationBar(container, {
    sNum, totalAyahs: surahData.ayahs.length, nameEn: surahData.nameEn, nameAr: surahData.nameAr,
    startAyah: () => seenAyah,
    getWords: (s, a) => (s === sNum ? (surahData.ayahs[a - 1] || {}).words || [] : []),
    onAyah: (a) => {
      const el = container.querySelector(`#mv-ayah-${a}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: el.getBoundingClientRect().height > window.innerHeight * 0.6 ? "start" : "center" });
      Storage.saveLastRead(sNum, a, surahData.nameAr, surahData.nameEn);
    }
  });
  // Remember reading position as ayahs scroll past.
  trackVisible(container, ".mv-ayah", (a) => { seenAyah = a; Storage.saveLastRead(sNum, a, surahData.nameAr, surahData.nameEn); });
  const target = container.querySelector(`#mv-ayah-${aNum}`);
  if (target && aNum > 1) target.scrollIntoView({ block: "start" });
}

async function renderMeaningViewRoute(container, sNum, aNum) {
  const data = await loadSurahData(sNum);
  return renderMeaningView(container, data, sNum, aNum);
}

function trackVisible(container, selector, onSeen) {
  if (!("IntersectionObserver" in window)) return;
  let timer = null;
  const io = new IntersectionObserver((entries) => {
    const vis = entries.filter((e) => e.isIntersecting).map((e) => Number(e.target.getAttribute("data-ayah")));
    if (!vis.length) return;
    clearTimeout(timer);
    timer = setTimeout(() => { if (container.isConnected) onSeen(Math.min(...vis)); }, 800);
  }, { rootMargin: "-30% 0px -50% 0px" });
  container.querySelectorAll(selector).forEach((el) => io.observe(el));
}

/* ── Page view ────────────────────────────────────────────────────────── */

/* Page colours: Off · Tajweed · Meaning (word colours) · Word parts */
const PAGE_COLOURS = ["off", "tajweed", "meaning", "parts"];

function pageAyahHtml(sNum, a, colours) {
  const words = a.words || [];
  const joined = words.map((w) => w.ar).join(" ");
  if (!words.length || !String(a.arFull || "").startsWith(joined)) return esc(a.arFull);
  // After the last word: the text's own marks (waqf signs etc., kept as they are), then the
  // ayah number. The source's numbered end glyph (a private-use font character) is replaced
  // with a marker drawn from the real ayah number: in a few ayahs (e.g. all of Al-Fatihah)
  // that glyph's number is off by one.
  const marks = a.arFull.slice(joined.length).replace(/[\uE000-\uF8FF]/g, "").trimEnd();
  const tail = `${esc(marks)} <span class="pv-end" aria-label="${t("ayahWord", state.lang)} ${a.number}">${toArabicDigits(a.number)}</span>`;
  const inner = (w, i) => {
    if (colours === "tajweed") return w.arTajweed || esc(w.ar);
    if (colours === "meaning") return `<span class="pv-mw c${i % 2}">${esc(w.ar)}</span>`;
    if (colours === "parts") return renderArabicWordHtml(w.ar, getMorphology(`${sNum}:${a.number}:${i + 1}`, w), true, "tint");
    return esc(w.ar);
  };
  return words.map((w, i) => `<span class="pw" data-w="${i}">${inner(w, i)}</span>`).join(" ") + tail;
}

const toArabicDigits = (n) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);

export async function renderPageView(container, sNum, aNum) {
  container.innerHTML = `<div class="screen active screen-quran qv-screen"><div class="qv-loading" aria-busy="true"><div class="skeleton-tile"></div><div class="skeleton-tile"></div></div></div>`;
  const pages = await loadPages();
  const colours = PAGE_COLOURS.includes(state.settings.pageColours) ? state.settings.pageColours : "off";
  if (!pages) { state.readingMode = "mushaf"; return router.resolveRoute(); }
  const page = pageOf(pages, sNum, aNum);
  const [s0, a0] = pages.p[page - 1];
  const [s1, a1] = page < 604 ? pages.p[page] : [115, 1];
  // Ayahs on this page: from (s0,a0) up to, but not including, (s1,a1).
  const surahNums = [];
  for (let s = s0; s <= Math.min(s1, 114); s++) if (s < s1 || a1 > 1) surahNums.push(s);
  const datas = await Promise.all(surahNums.map((s) => loadSurahData(s)));
  const blocks = [];
  datas.forEach((d) => {
    const from = d.number === s0 ? a0 : 1;
    const to = d.number === s1 ? a1 - 1 : d.ayahs.length;
    if (to < from) return;
    blocks.push({ d, ayahs: d.ayahs.slice(from - 1, to) });
  });
  const main = blocks[0] ? blocks[0].d : await loadSurahData(sNum);
  const pageHtml = blocks.map(({ d, ayahs }) => {
    const startsSurah = ayahs[0] && ayahs[0].number === 1;
    const head = startsSurah ? `
      <div class="pv-surah-head"><span lang="ar" dir="rtl">${esc(d.nameAr)}</span><small>${esc(d.nameEn)}</small></div>
      ${d.number !== 1 && d.number !== 9 ? `<p class="pv-bismillah" lang="ar" dir="rtl">${esc(window.BASEERAH_BISMILLAH || "")}</p>` : ""}` : "";
    const text = ayahs.map((a) => {
      return `<span class="pv-ayah" data-s="${d.number}" data-a="${a.number}">${pageAyahHtml(d.number, a, colours)}</span>`;
    }).join(" ");
    return `${head}<p class="pv-text" lang="ar" dir="rtl">${text}</p>`;
  }).join("");

  const juz = pages.j[page - 1];
  const colourBar = `
    <div class="pv-colours" role="group" aria-label="${t("pageColoursLabel", state.lang)}">
      <span class="pv-colours-label">${t("pageColoursLabel", state.lang)}</span>
      <div class="mode-pill-toggle toggle-compact pv-colour-pills">
        ${PAGE_COLOURS.map((c) => `<button type="button" class="mode-pill-btn ${c === colours ? "active" : ""}" data-colours="${c}" aria-pressed="${c === colours}">${t(`pageColours_${c}`, state.lang)}</button>`).join("")}
      </div>
      ${colours !== "off" ? `<p class="pv-colours-hint">${t(`pageColoursHint_${colours}`, state.lang)}</p>` : ""}
    </div>`;
  container.innerHTML = `
    <div class="screen active screen-quran qv-screen pv-screen">
      ${headerHtml(main, "page", `<span class="qv-page-meta">${t("pageWord", state.lang)} ${page} · ${t("juzWord", state.lang)} ${juz}</span>`)}
      <main class="pv-wrap">
        ${colourBar}
        <div class="pv-page pv-colours-${colours}" dir="rtl">
          <div class="pv-frame">${pageHtml}</div>
          <div class="pv-footer"><span>${toArabicDigits(page)}</span></div>
        </div>
        <nav class="pv-nav" aria-label="${t("pageWord", state.lang)}">
          <button type="button" class="pv-btn" data-go="${page + 1}" ${page >= 604 ? "disabled" : ""} aria-label="${t("nextPage", state.lang)}">‹ ${t("nextPage", state.lang)}</button>
          <span class="pv-count">${page} / 604</span>
          <button type="button" class="pv-btn" data-go="${page - 1}" ${page <= 1 ? "disabled" : ""} aria-label="${t("prevPage", state.lang)}">${t("prevPage", state.lang)} ›</button>
        </nav>
      </main>
    </div>`;

  Storage.saveLastRead(s0, a0, main.nameAr, main.nameEn);
  const goPage = (p) => {
    if (p < 1 || p > 604) return;
    const [s, a] = pages.p[p - 1];
    router.navigate(`quran/${s}/${a}`);
  };
  wireHeader(container, () => renderPageView(container, sNum, aNum));
  container.querySelectorAll("[data-colours]").forEach((b) => b.addEventListener("click", () => {
    state.settings.pageColours = b.getAttribute("data-colours");
    Storage.saveSettings(state.settings);
    renderPageView(container, sNum, aNum);
  }));
  container.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => goPage(Number(b.getAttribute("data-go")))));
  // Swipe: Quran pages turn right-to-left (swipe right = next page).
  const pv = container.querySelector(".pv-page");
  let x0 = null;
  pv.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  pv.addEventListener("touchend", (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 60) goPage(dx > 0 ? page + 1 : page - 1);
  });
  const onKey = (e) => {
    if (!container.isConnected) { document.removeEventListener("keydown", onKey); return; }
    if (e.key === "ArrowLeft") goPage(page + 1);
    if (e.key === "ArrowRight") goPage(page - 1);
  };
  document.addEventListener("keydown", onKey);
  // Tap a word → its meaning; double-tap / long-press → hear it.
  const frame = container.querySelector(".pv-frame");
  const wordArgs = (el) => {
    const ay = el.closest(".pv-ayah");
    return ay ? [Number(ay.getAttribute("data-s")), Number(ay.getAttribute("data-a")), Number(el.getAttribute("data-w"))] : null;
  };
  frame.addEventListener("click", async (e) => {
    const el = e.target.closest(".pw");
    if (!el) return;
    const [s, a, i] = wordArgs(el);
    wordTap(el,
      async () => {
        if (audioManager.seekToWord(s, a, i)) return;
        const d = await loadSurahData(s);
        const word = ((d.ayahs[a - 1] || {}).words || [])[i];
        if (word) UIComponents.showWordSheet({ word, surahNum: s, ayahNum: a, wordIndex: i, surahName: d.nameEn,
          onOpenWbw: () => { state.readingMode = "meaning"; router.navigate(`quran/${s}/${a}`); } });
      },
      () => reciteWordGlow(s, a, i, el));
  });
  bindLongPressRecite(frame, ".pw", wordArgs);
  showRecitHintOnce();

  // Recitation of this page: from its first ayah, through the surah; the page
  // turns by itself when the recitation reaches the next page.
  const sd = datas.find((d) => d.number === s0) || main;
  const onPage = (s, a) => !!frame.querySelector(`.pv-ayah[data-s="${s}"][data-a="${a}"]`);
  const markAyah = (s, a) => frame.querySelectorAll(".pv-ayah").forEach((el) => {
    el.classList.toggle("is-reciting-ayah", Number(el.getAttribute("data-s")) === s && Number(el.getAttribute("data-a")) === a);
  });
  mountRecitationBar(container, {
    sNum: s0, totalAyahs: sd.ayahs.length, nameEn: sd.nameEn, nameAr: sd.nameAr,
    startAyah: () => a0,
    getWords: (s, a) => (s === s0 ? (sd.ayahs[a - 1] || {}).words || [] : []),
    onAyah: (a) => {
      if (!container.isConnected) return;
      if (onPage(s0, a)) markAyah(s0, a);
      else router.navigate(`quran/${s0}/${a}`);
    }
  });
  let litW = null;
  audioManager.onWordHighlight = (idx) => {
    if (litW) { litW.classList.remove("mw-reciting"); litW = null; }
    if (idx === null || idx === undefined || audioManager.currentSurah !== s0) return;
    markAyah(s0, audioManager.currentAyah);
    const el = frame.querySelector(`.pv-ayah[data-s="${s0}"][data-a="${audioManager.currentAyah}"] .pw[data-w="${idx}"]`);
    if (el) { el.classList.add("mw-reciting"); litW = el; }
  };
  if (audioManager.currentSurah === s0 && audioManager.currentAyah) markAyah(s0, audioManager.currentAyah);
}
