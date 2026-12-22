/* Baseerah — Search: surahs, ayahs (Arabic, Urdu, English) and Hadith in one box.
 * Routes: #search, #search/<text>, #search/<text>/hadith */
import { state } from "../core/state.js";
import { t } from "../core/i18n.js";
import { router } from "../core/router.js";
import { Icons } from "../ui/icons.js";
import { UIComponents } from "../ui/components.js";
import { Hadith, HADITH_BOOKS } from "../core/hadith.js";
import { findSurahs, findReference, searchAyahs, loadSearchIndex, RecentSearches } from "../core/search.js";
import { prepareQuery, highlight } from "../core/text-match.js";
import { ayahText } from "../core/ayah-text.js";

const L = (k) => t(k, state.lang);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const STEP = 15;
const EXAMPLES = ["2:255", "Yaseen", "mercy", "صبر", "Bukhari 13"];

let hadithCtrl = null;

export function renderSearchScreen(container, params = []) {
  if (hadithCtrl) { hadithCtrl.abort(); hadithCtrl = null; }
  let query = params[0] || "";
  let scope = params[1] === "hadith" ? "hadith" : "quran";
  let run = 0;

  container.innerHTML = `
    <div class="screen active screen-search" dir="ltr">
      <header class="settings-page-header sr-header">
        <div class="sr-top">
          <button type="button" class="btn-header-back settings-back" aria-label="${L("home")}">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
            <span>${L("home")}</span>
          </button>
          <h1 class="settings-page-title">${L("search")}</h1>
        </div>
        <form class="sr-box" role="search" autocomplete="off">
          <span class="sr-icon" aria-hidden="true">${Icons.search(20)}</span>
          <input type="search" id="sr-input" dir="auto" enterkeyhint="search" autocapitalize="off" autocorrect="off" spellcheck="false"
            placeholder="${esc(L("searchAllPh"))}" aria-label="${esc(L("searchAllPh"))}" value="${esc(query)}">
          <button type="button" class="sr-clear" aria-label="${L("searchClear")}" hidden>${Icons.close(16)}</button>
        </form>
        <div class="sr-tabs" role="tablist" aria-label="${L("search")}">
          <button type="button" role="tab" class="sr-tab" id="sr-tab-quran" data-scope="quran" aria-controls="sr-body">${L("navQuran")}</button>
          <button type="button" role="tab" class="sr-tab" id="sr-tab-hadith" data-scope="hadith" aria-controls="sr-body">${L("hadithTitle")}</button>
        </div>
      </header>
      <main class="sr-main" id="sr-body" role="tabpanel" aria-live="polite"></main>
    </div>`;

  const input = container.querySelector("#sr-input");
  const body = container.querySelector(".sr-main");
  const clear = container.querySelector(".sr-clear");

  const remember = () => {
    const path = query.trim() ? `search/${encodeURIComponent(query.trim())}${scope === "hadith" ? "/hadith" : ""}` : "search";
    // Keep what was typed in the address, so Back from a result returns to the results.
    if (location.hash.replace(/^#\/?/, "").split("/")[0] === "search") history.replaceState(history.state, "", `#${path}`);
  };
  const open = (route) => { RecentSearches.add(query); remember(); router.navigate(route); };

  const markTabs = () => container.querySelectorAll("[data-scope]").forEach((b) => {
    const on = b.getAttribute("data-scope") === scope;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });

  function drawStart() {
    const recent = RecentSearches.get();
    body.innerHTML = `
      ${recent.length ? `
        <section class="sr-section">
          <div class="sr-section-head"><h2>${L("searchRecent")}</h2><button type="button" class="sr-link" data-clear-recent>${L("searchClearRecent")}</button></div>
          <ul class="sr-recent">${recent.map((r) => `<li><button type="button" data-q="${esc(r)}">${Icons.history(18)}<span dir="auto">${esc(r)}</span></button></li>`).join("")}</ul>
        </section>` : ""}
      <section class="sr-section">
        <div class="sr-section-head"><h2>${L("searchTry")}</h2></div>
        <div class="sr-chips">${EXAMPLES.map((x) => `<button type="button" class="sr-chip" data-q="${esc(x)}" dir="auto">${esc(x)}</button>`).join("")}</div>
        <p class="sr-help">${L("searchHelp")}</p>
      </section>`;
  }

  const refCard = (ref) => {
    if (!ref) return "";
    const info = ref.surah ? (window.BASEERAH_INDEX || [])[ref.surah - 1] : null;
    const title = ref.type === "hadith" ? `${ref.book === "bukhari" ? "Sahih al-Bukhari" : "Sahih Muslim"} ${ref.number}`
      : ref.type === "juz" ? `${L("juzWord")} ${ref.number}` : `${info ? info.nameEn : ""} ${ref.surah}:${ref.ayah}`;
    const sub = ref.type === "juz" ? `${info ? info.nameEn : ""} ${ref.surah}:${ref.ayah}` : "";
    return `
      <button type="button" class="sr-goto" data-open="${ref.route}">
        <span class="sr-goto-icon" aria-hidden="true">${ref.type === "hadith" ? Icons.scroll(22) : Icons.book(22)}</span>
        <span class="sr-goto-text"><small>${L("searchGoTo")}</small><strong>${esc(title)}</strong>${sub ? `<small>${esc(sub)}</small>` : ""}</span>
        ${Icons.arrowRight(18)}
      </button>`;
  };

  const surahRow = (s) => `
    <button type="button" class="sr-surah" data-open="quran/${s.number}/1">
      ${UIComponents.getAyahMedallionSvg(s.number, 38)}
      <span class="sr-surah-text"><strong>${esc(s.nameEn)}</strong><small>${s.ayahCount} ${L("ayahsWord")}</small></span>
      <span class="sr-surah-ar" lang="ar" dir="rtl">${esc(s.nameAr)}</span>
    </button>`;

  const ayahCard = (r, q) => {
    const info = (window.BASEERAH_INDEX || [])[r.s - 1] || {};
    const pref = state.settings.translationDisplay === "ur" ? "ur" : "en";
    const lang = r.field === "ar" ? pref : r.field;
    const text = (lang === "ur" ? r.ur : r.en) || r.en || "";
    return `
      <button type="button" class="sr-ayah" data-open="quran/${r.s}/${r.a}">
        <span class="sr-ref">${esc(info.nameEn || "")} <bdi>${r.s}:${r.a}</bdi></span>
        <span class="sr-ayah-ar" lang="ar" dir="rtl" data-ar="${r.s}:${r.a}" data-mark="${r.field === "ar" ? 1 : 0}">&nbsp;</span>
        <span class="sr-ayah-tr" lang="${lang}" dir="${lang === "ur" ? "rtl" : "ltr"}">${highlight(text.replace(/\[\d+\]/g, ""), q)}</span>
      </button>`;
  };

  /* The Arabic always comes from the Quran text itself, not from the search index. */
  async function fillArabic(q) {
    const { loadSurahData } = await import("./quran-views.js");
    for (const el of body.querySelectorAll("[data-ar]:not([data-done])")) {
      el.setAttribute("data-done", "1");
      const [s, a] = el.getAttribute("data-ar").split(":").map(Number);
      loadSurahData(s).then((d) => {
        const text = ayahText(d.ayahs[a - 1]);
        if (el.getAttribute("data-mark") === "1") el.innerHTML = highlight(text, q, 30);
        else el.textContent = text.split(" ").length > 30 ? `${text.split(" ").slice(0, 30).join(" ")} …` : text;
      }).catch(() => el.remove());
    }
  }

  const empty = (text, hint) => `<div class="sr-empty">${Icons.search(40)}<p>${text}</p>${hint ? `<small>${hint}</small>` : ""}</div>`;
  const skeleton = () => `<div class="sr-skel" role="status" aria-label="${L("loading")}">${"<span></span>".repeat(4)}</div>`;

  async function drawQuran() {
    const my = ++run;
    const ref = findReference(query);
    const surahs = findSurahs(query).slice(0, 6);
    const q = prepareQuery(query);
    const head = `${refCard(ref)}
      ${surahs.length ? `<section class="sr-section"><div class="sr-section-head"><h2>${L("surahs")}</h2></div><div class="sr-list">${surahs.map(surahRow).join("")}</div></section>` : ""}`;
    if (!q || /^[\d\s]+$/.test(q.text)) {
      body.innerHTML = head.trim() ? head : empty(`${L("searchNoResults")} “${esc(query.trim())}”`, L("searchHelp"));
      return;
    }
    if (!body.querySelector(".sr-ayah")) body.innerHTML = head + skeleton();
    let res;
    try { res = await searchAyahs(query); } catch (_) {
      if (my === run) body.innerHTML = head + empty(L("searchOffline"));
      return;
    }
    if (my !== run) return;
    let shown = STEP;
    const list = () => `
      <section class="sr-section">
        <div class="sr-section-head"><h2>${L("searchAyahs")}</h2><span class="sr-count">${res.length.toLocaleString("en-US")}</span></div>
        <div class="sr-list">${res.slice(0, shown).map((r) => ayahCard(r, q)).join("")}</div>
        ${res.length > shown ? `<button type="button" class="sr-more">${L("searchShowMore")}</button>` : ""}
      </section>`;
    const toHadith = `<button type="button" class="sr-to-hadith" data-to-hadith>${Icons.scroll(20)}<span>${L("searchInHadith")} “<bdi>${esc(query.trim())}</bdi>”</span>${Icons.arrowRight(16)}</button>`;
    const draw = () => {
      body.innerHTML = res.length ? head + list() + toHadith
        : (head.trim() ? head + toHadith : empty(`${L("searchNoResults")} “${esc(query.trim())}”`, L("searchHelp")) + toHadith);
      fillArabic(q);
      const more = body.querySelector(".sr-more");
      if (more) more.addEventListener("click", () => {
        shown += STEP * 2;
        const y = window.scrollY;
        draw();
        window.scrollTo(0, y);
      });
    };
    draw();
  }

  async function drawHadith() {
    const my = ++run;
    if (hadithCtrl) hadithCtrl.abort();
    const ref = findReference(query);
    const head = refCard(ref && ref.type === "hadith" ? ref : null);
    const q = prepareQuery(query);
    if (!q || ref && ref.type === "hadith") { body.innerHTML = head || empty(L("searchHadithStart")); return; }
    const ctrl = new AbortController();
    hadithCtrl = ctrl;
    body.innerHTML = `<div class="sr-progress" role="status"><p>${L("hadithSearching")}</p><span class="sr-bar"><i></i></span><small>${L("searchHadithFirst")}</small></div>`;
    const bar = body.querySelector(".sr-bar i");
    try {
      const idx = await Hadith.loadIndex();
      const total = idx.books.reduce((n, b) => n + b.chapters.length, 0);
      const done = {};
      const found = await Promise.all(HADITH_BOOKS.map((b) => Hadith.search(b, query, {
        signal: ctrl.signal, limit: 150,
        onProgress: (d) => { done[b] = d; bar.style.width = `${Math.round(((done.bukhari || 0) + (done.muslim || 0)) / total * 100)}%`; }
      }).then((r) => ({ b, r }))));
      if (ctrl.signal.aborted || my !== run) return;
      const name = Object.fromEntries(idx.books.map((b) => [b.id, b.name]));
      const all = found.flatMap(({ b, r }) => r.map((h, i) => ({ ...h, book: b, i }))).sort((x, y) => y.score - x.score || x.i - y.i); // equal matches: the two books take turns
      const count = found.reduce((n, { r }) => n + r.total, 0);
      let shown = STEP;
      const card = (h) => {
        const lang = q.arabic ? (h.ur ? "ur" : "ar") : "en";
        const text = lang === "ur" ? h.ur : lang === "ar" ? h.ar : (h.en || h.ur);
        return `
          <button type="button" class="sr-ayah sr-hadith" data-open="hadith/${h.book}/${h.chapter}/${h.n}">
            <span class="sr-ref">${esc(name[h.book])} <bdi>${h.n}</bdi></span>
            <span class="sr-ayah-tr" lang="${lang}" dir="${lang === "en" ? "ltr" : "rtl"}">${highlight(text, q, 44)}</span>
            <small class="sr-chapter">${esc(h.chapterName)}</small>
          </button>`;
      };
      const draw = () => {
        body.innerHTML = head + (all.length ? `
          <section class="sr-section">
            <div class="sr-section-head"><h2>${L("hadithTitle")}</h2><span class="sr-count">${count.toLocaleString("en-US")}</span></div>
            <div class="sr-list">${all.slice(0, shown).map(card).join("")}</div>
            ${all.length > shown ? `<button type="button" class="sr-more">${L("searchShowMore")}</button>` : ""}
          </section>` : empty(`${L("searchNoResults")} “${esc(query.trim())}”`, L("searchHelp")));
        const more = body.querySelector(".sr-more");
        if (more) more.addEventListener("click", () => { shown += STEP * 2; const y = window.scrollY; draw(); window.scrollTo(0, y); });
      };
      draw();
    } catch (_) {
      if (!ctrl.signal.aborted && my === run) body.innerHTML = head + empty(L("hadithOffline"));
    }
  }

  let timer = null;
  function update(now = false) {
    clear.hidden = !query;
    markTabs();
    clearTimeout(timer);
    if (hadithCtrl && !now) hadithCtrl.abort();
    if (!query.trim()) { run++; drawStart(); remember(); return; }
    timer = setTimeout(() => { remember(); scope === "hadith" ? drawHadith() : drawQuran(); }, now ? 0 : scope === "hadith" ? 600 : 160);
  }
  const setQuery = (q) => { query = q; input.value = q; update(true); window.scrollTo(0, 0); };

  input.addEventListener("focus", () => { loadSearchIndex().catch(() => { /* shown when a search is made */ }); }, { once: true });
  input.addEventListener("input", () => { query = input.value; update(); });
  container.querySelector(".sr-box").addEventListener("submit", (e) => {
    e.preventDefault();
    RecentSearches.add(query);
    input.blur(); // hides the keyboard so the results are visible
    update(true);
  });
  clear.addEventListener("click", () => { setQuery(""); input.focus(); });
  container.querySelector(".btn-header-back").addEventListener("click", () => router.navigate("home"));
  container.querySelector(".sr-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-scope]");
    if (b) { scope = b.getAttribute("data-scope"); update(true); }
  });
  body.addEventListener("click", (e) => {
    const el = e.target.closest("[data-open], [data-q], [data-clear-recent], [data-to-hadith]");
    if (!el) return;
    if (el.hasAttribute("data-open")) open(el.getAttribute("data-open"));
    else if (el.hasAttribute("data-q")) setQuery(el.getAttribute("data-q"));
    else if (el.hasAttribute("data-to-hadith")) { scope = "hadith"; RecentSearches.add(query); update(true); window.scrollTo(0, 0); }
    else { RecentSearches.clear(); drawStart(); }
  });

  update(true);
  if (!query) input.focus({ preventScroll: true });
}
