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
import { renderArabicWordHtml, getMorphology } from "../core/morphology.js";

const pad3 = (n) => String(n).padStart(3, "0");
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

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
          <button type="button" class="mv-play" data-play="${a.number}" aria-label="${t("playAyah", state.lang)}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
          </button>
        </div>
        <p class="mv-ar" dir="rtl">${ar}</p>
        <p class="mv-gloss ${glossLang}" dir="${glossLang === "ur" ? "rtl" : "ltr"}" lang="${glossLang}">${gl}</p>
        ${showFull && full ? `<p class="mv-full ${glossLang}" dir="${glossLang === "ur" ? "rtl" : "ltr"}" lang="${glossLang}">${esc(full).replace(/\[(\d+)\]/g, "")}</p>` : ""}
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
      const n = Number(play.getAttribute("data-play"));
      audioManager.playSurah(sNum, n, surahData.ayahs.length, { getWords: (s, a) => (s === sNum ? (surahData.ayahs[a - 1] || {}).words || [] : []) });
      return;
    }
    const wEl = e.target.closest(".mv-w");
    if (!wEl) return;
    const ayEl = wEl.closest(".mv-ayah");
    const ay = Number(ayEl.getAttribute("data-ayah"));
    const idx = Number(wEl.getAttribute("data-w"));
    if (audioManager.seekToWord(sNum, ay, idx)) return;
    const word = (surahData.ayahs[ay - 1].words || [])[idx];
    if (word) UIComponents.showWordSheet({ word, surahNum: sNum, ayahNum: ay, wordIndex: idx, surahName: surahData.nameEn });
  });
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
  audioManager.onAyahChange = (s, a) => {
    if (s !== sNum) return;
    const el = container.querySelector(`#mv-ayah-${a}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    Storage.saveLastRead(sNum, a, surahData.nameAr, surahData.nameEn);
  };
  // Remember reading position as ayahs scroll past.
  trackVisible(container, ".mv-ayah", (a) => Storage.saveLastRead(sNum, a, surahData.nameAr, surahData.nameEn));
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
  if (colours === "off" || !words.length || !String(a.arFull || "").startsWith(joined)) return esc(a.arFull);
  const tail = esc(a.arFull.slice(joined.length)); // numbered end-of-ayah glyph
  let body;
  if (colours === "tajweed") {
    body = words.map((w) => w.arTajweed || esc(w.ar)).join(" ");
  } else if (colours === "meaning") {
    body = words.map((w, i) => `<span class="pv-mw c${i % 2}">${esc(w.ar)}</span>`).join(" ");
  } else {
    body = words.map((w, i) => renderArabicWordHtml(w.ar, getMorphology(`${sNum}:${a.number}:${i + 1}`, w), true, "tint")).join(" ");
  }
  return body + tail;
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
      return `<span class="pv-ayah" data-s="${d.number}" data-a="${a.number}" tabindex="0" role="button">${pageAyahHtml(d.number, a, colours)}</span>`;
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
  // Tap an ayah → open it in Word by word / Meaning.
  container.querySelector(".pv-frame").addEventListener("click", (e) => {
    const el = e.target.closest(".pv-ayah");
    if (!el) return;
    state.readingMode = "meaning";
    router.navigate(`quran/${el.getAttribute("data-s")}/${el.getAttribute("data-a")}`);
  });
}
