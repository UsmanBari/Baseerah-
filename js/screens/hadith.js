/* Baseerah — Hadith: Sahih al-Bukhari and Sahih Muslim (phone app only)
 * Routes:
 *   #hadith                         the two books, saved hadith, find by number
 *   #hadith/saved                   saved hadith
 *   #hadith/<book>                  chapters + search in the book
 *   #hadith/<book>/<chapter>[/<n>]  read a chapter (scrolls to hadith n)
 *   #hadith/<book>/n/<number>       open a hadith by its number
 * Text is shown exactly as in the source data (see js/core/hadith.js).
 */
import { state } from "../core/state.js";
import { t, ur } from "../core/i18n.js";
import { router } from "../core/router.js";
import { Storage } from "../core/storage.js";
import { Icons } from "../ui/icons.js";
import { Hadith, HADITH_BOOKS } from "../core/hadith.js";
import { UIComponents } from "../ui/components.js";

const L = (k) => t(k, state.lang);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const PAGE = 25; // hadith drawn per batch in a long chapter
let searchAbort = null;

function showPrefs() {
  const s = state.settings.hadithShow || {};
  const urDefault = state.lang === "ur";
  return {
    ar: s.ar !== false,
    ur: typeof s.ur === "boolean" ? s.ur : urDefault,
    en: typeof s.en === "boolean" ? s.en : !urDefault
  };
}
function setShowPref(key, on) {
  const p = showPrefs();
  p[key] = on;
  if (!p.ar && !p.ur && !p.en) p[key === "en" ? "ur" : "en"] = true; // keep at least one
  state.settings.hadithShow = p;
  Storage.saveSettings(state.settings);
}

function shell(title, titleUrKey, backRoute, body, extraHeader = "") {
  return `
    <div class="screen active screen-hadith" dir="ltr">
      <header class="settings-page-header hd-header">
        <button type="button" class="btn-header-back settings-back" data-back="${backRoute}" aria-label="${L("back")}">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
          <span>${backRoute === "home" ? L("home") : L("back")}</span>
        </button>
        <h1 class="settings-page-title">${esc(title)}${titleUrKey ? ` <span class="bi-ur" lang="ur" dir="rtl">${esc(titleUrKey)}</span>` : ""}</h1>
        ${extraHeader}
      </header>
      <main class="hd-main">${body}</main>
    </div>`;
}

function bindBack(container) {
  const b = container.querySelector("[data-back]");
  if (b) b.addEventListener("click", () => router.navigate(b.getAttribute("data-back")));
}

function offline(container) {
  const m = container.querySelector(".hd-main");
  if (m) m.innerHTML = `<p class="hd-empty">${L("hadithOffline")}</p>`;
}

export async function renderHadithScreen(container, params = []) {
  if (searchAbort) { searchAbort.abort(); searchAbort = null; }
  const [a, b, c] = params;
  if (!a) return renderBooks(container);
  if (a === "saved") return state.isKiosk ? renderBooks(container) : renderSaved(container);
  if (!HADITH_BOOKS.includes(a)) return renderBooks(container);
  if (b === "n" && c) return openByNumber(container, a, Number(c));
  if (b !== undefined && b !== "") return renderChapter(container, a, Number(b), c ? Number(c) : null);
  return renderBook(container, a);
}

/* ---------- #hadith ---------- */
async function renderBooks(container) {
  container.innerHTML = shell(L("hadithTitle"), ur("hadithTitle"), "home", `<p class="hd-empty">${L("loading")}</p>`);
  bindBack(container);
  let idx;
  try { idx = await Hadith.loadIndex(); } catch (e) { return offline(container); }
  const saved = Hadith.getSaved();
  container.querySelector(".hd-main").innerHTML = `
    <p class="hd-intro">${L("hadithIntro")}</p>
    <section class="hd-today" aria-live="polite" hidden></section>
    <div class="hd-books">
      ${idx.books.map((bk) => `
        <button type="button" class="hd-book hd-book-${bk.id}" data-nav-to="hadith/${bk.id}">
          <span class="hd-book-icon" aria-hidden="true">${Icons.book(26)}</span>
          <span class="hd-book-text">
            <strong>${esc(bk.name)}</strong>
            <span class="hd-book-ur" lang="ur" dir="rtl">${esc(bk.nameUr)}</span>
            <small>${bk.count.toLocaleString("en-US")} ${L("hadithCount")} · ${bk.chapters.length} ${L("hadithBooksWord")}</small>
          </span>
          ${Icons.arrowRight(18)}
        </button>`).join("")}
    </div>
    <form class="hd-jump" autocomplete="off">
      <label class="hd-jump-label" for="hd-jump-num">${L("hadithFindByNumber")}</label>
      <div class="hd-jump-row">
        <select id="hd-jump-book" aria-label="${L("hadithBook")}">
          ${idx.books.map((bk) => `<option value="${bk.id}">${esc(bk.name)}</option>`).join("")}
        </select>
        <input id="hd-jump-num" type="number" inputmode="numeric" min="1" placeholder="1" required>
        <button type="submit" class="hd-btn-primary">${L("hadithOpen")}</button>
      </div>
    </form>
    ${state.isKiosk ? "" : `<button type="button" class="hd-saved-link" data-nav-to="hadith/saved">
      ${Icons.bookmark(20)} <span>${L("hadithSaved")}</span> <b>${saved.length}</b>
    </button>`}
    <p class="hd-source">${L("hadithSource")}</p>`;
  bindNav(container);
  fillHadithOfTheDay(container.querySelector(".hd-today"), idx);
  container.querySelector(".hd-jump").addEventListener("submit", (e) => {
    e.preventDefault();
    const bk = container.querySelector("#hd-jump-book").value;
    const n = parseInt(container.querySelector("#hd-jump-num").value, 10);
    if (n > 0) router.navigate(`hadith/${bk}/n/${n}`);
  });
}

/* Hadith of the day: the same short-hadith list as the daily notification,
 * one per day (the same for everyone on a given date), shown in full. */
async function fillHadithOfTheDay(box, idx) {
  if (!box) return;
  try {
    const list = (await import("../../netlify/lib/hadith-en.mjs")).default;
    const now = new Date();
    const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
    const [bookId, num, ch] = list[((day * 97) % list.length + list.length) % list.length];
    const rows = await Hadith.chapter(bookId, ch);
    const h = rows.find((x) => x.n === num);
    if (!h || !box.isConnected) return;
    const bk = idx.books.find((b) => b.id === bookId);
    const p = showPrefs();
    const tr = state.lang === "ur" && h.ur ? `<p class="hd-ur" lang="ur" dir="rtl">${esc(h.ur)}</p>` : (h.en ? `<p class="hd-en">${esc(h.en)}</p>` : "");
    box.innerHTML = `
      <div class="hd-today-head">
        <span class="hd-today-kicker">${Icons.scroll(16)} ${L("hadithOfTheDay")}</span>
        <span class="hd-today-ref">${esc(bk ? bk.name : "")} ${h.n}</span>
      </div>
      ${p.ar && h.ar ? `<p class="hd-ar" lang="ar" dir="rtl">${esc(h.ar)}</p>` : ""}
      ${tr}
      <button type="button" class="hd-btn-primary hd-today-open" data-nav-to="hadith/${bookId}/${ch}/${h.n}">${L("hadithReadInBook")} ${Icons.arrowRight(16)}</button>`;
    box.hidden = false;
    bindNav(box);
  } catch (_) { /* offline: just the books */ }
}

function bindNav(container) {
  container.querySelectorAll("[data-nav-to]").forEach((el) => {
    el.addEventListener("click", () => router.navigate(el.getAttribute("data-nav-to")));
  });
}

/* ---------- #hadith/<book>/n/<number> ---------- */
async function openByNumber(container, bookId, num) {
  container.innerHTML = shell(L("hadithTitle"), "", "hadith", `<p class="hd-empty">${L("loading")}</p>`);
  bindBack(container);
  try {
    const ch = Number.isFinite(num) ? await Hadith.chapterOf(bookId, num) : null;
    if (ch === null) {
      container.querySelector(".hd-main").innerHTML = `<p class="hd-empty">${L("hadithNotFound")}</p>`;
      return;
    }
    history.replaceState(null, "", `#hadith/${bookId}/${ch}/${num}`);
    renderChapter(container, bookId, ch, num);
  } catch (e) { offline(container); }
}

/* ---------- #hadith/<book> ---------- */
async function renderBook(container, bookId) {
  container.innerHTML = shell("", "", "hadith", `<p class="hd-empty">${L("loading")}</p>`);
  bindBack(container);
  let bk;
  try { bk = await Hadith.book(bookId); } catch (e) { return offline(container); }
  container.querySelector(".settings-page-title").innerHTML = `${esc(bk.name)} <span class="bi-ur" lang="ur" dir="rtl">${esc(bk.nameUr)}</span>`;
  container.querySelector(".hd-main").innerHTML = `
    <form class="hd-search" role="search" autocomplete="off">
      <span class="hd-search-icon" aria-hidden="true">${Icons.search(18)}</span>
      <input type="search" id="hd-search-input" placeholder="${L("hadithSearchPh")}" aria-label="${L("hadithSearchPh")}">
      <button type="submit" class="hd-btn-primary">${L("search")}</button>
    </form>
    <div class="hd-search-results" hidden></div>
    <ol class="hd-chapters">
      ${bk.chapters.map((c) => `
        <li><button type="button" class="hd-chapter" data-nav-to="hadith/${bookId}/${c.n}">
          <span class="hd-ch-num">${c.n}</span>
          <span class="hd-ch-name">${esc(c.name)}</span>
          <span class="hd-ch-count">${c.count}</span>
        </button></li>`).join("")}
    </ol>`;
  bindNav(container);

  const form = container.querySelector(".hd-search");
  const input = form.querySelector("input");
  const box = container.querySelector(".hd-search-results");
  const list = container.querySelector(".hd-chapters");
  input.addEventListener("input", () => {
    if (!input.value.trim()) { box.hidden = true; list.hidden = false; if (searchAbort) searchAbort.abort(); }
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (q.length < 2) return;
    if (/^\d+$/.test(q)) { router.navigate(`hadith/${bookId}/n/${q}`); return; }
    if (searchAbort) searchAbort.abort();
    const ctrl = new AbortController();
    searchAbort = ctrl;
    list.hidden = true;
    box.hidden = false;
    box.innerHTML = `<p class="hd-empty" role="status">${L("hadithSearching")} <span class="hd-prog">0%</span></p>`;
    try {
      const res = await Hadith.search(bookId, q, {
        signal: ctrl.signal,
        onProgress: (d, n) => { const p = box.querySelector(".hd-prog"); if (p) p.textContent = `${Math.round((d / n) * 100)}%`; }
      });
      if (ctrl.signal.aborted) return;
      box.innerHTML = res.length
        ? `<p class="hd-result-count">${res.length >= 60 ? "60+" : res.length} ${L("hadithResults")}</p>` + res.map((h) => `
          <button type="button" class="hd-result" data-nav-to="hadith/${bookId}/${h.chapter}/${h.n}">
            <span class="hd-result-ref">${esc(bk.name)} ${h.n} · ${esc(h.chapterName)}</span>
            <span class="hd-result-text" ${state.lang === "ur" && h.ur ? 'lang="ur" dir="rtl"' : ""}>${esc(snippet(state.lang === "ur" && h.ur ? h.ur : (h.en || h.ur || h.ar), q))}</span>
          </button>`).join("")
        : `<p class="hd-empty">${L("hadithNoResults")}</p>`;
      bindNav(box);
    } catch (err) {
      if (!ctrl.signal.aborted) box.innerHTML = `<p class="hd-empty">${L("hadithOffline")}</p>`;
    }
  });
}

function snippet(text, q) {
  const t0 = String(text || "");
  const i = t0.toLowerCase().indexOf(q.toLowerCase().split(/\s+/)[0]);
  if (i < 0 || t0.length <= 180) return t0.length > 180 ? t0.slice(0, 178) + "…" : t0;
  const start = Math.max(0, i - 60);
  return (start ? "…" : "") + t0.slice(start, start + 180) + (start + 180 < t0.length ? "…" : "");
}

/* ---------- #hadith/<book>/<chapter>[/<n>] ---------- */
async function renderChapter(container, bookId, chNum, focusN) {
  container.innerHTML = shell("", "", `hadith/${bookId}`, `<p class="hd-empty">${L("loading")}</p>`);
  bindBack(container);
  let bk, rows;
  try {
    bk = await Hadith.book(bookId);
    rows = await Hadith.chapter(bookId, chNum);
  } catch (e) { return offline(container); }
  const chIdx = bk.chapters.findIndex((c) => c.n === chNum);
  const ch = bk.chapters[chIdx];
  if (!ch) return offline(container);
  container.querySelector(".settings-page-title").innerHTML = `${esc(bk.name)}`;

  const main = container.querySelector(".hd-main");
  const prev = bk.chapters[chIdx - 1];
  const next = bk.chapters[chIdx + 1];
  main.innerHTML = `
    <div class="hd-ch-head">
      <span class="hd-ch-kicker">${L("hadithBookWord")} ${ch.n}</span>
      <h2>${esc(ch.name)}</h2>
      <span class="hd-ch-meta">${ch.count} ${L("hadithCount")}</span>
    </div>
    <div class="hd-show" role="group" aria-label="${L("hadithShow")}">
      ${["ar", "ur", "en"].map((k) => `<button type="button" class="hd-show-btn" data-show="${k}" aria-pressed="${showPrefs()[k]}">${L("hadithShow_" + k)}</button>`).join("")}
    </div>
    <div class="hd-list"></div>
    <div class="hd-more-wrap"></div>
    <nav class="hd-ch-nav">
      ${prev ? `<button type="button" class="hd-ch-nav-btn" data-nav-to="hadith/${bookId}/${prev.n}">‹ ${esc(prev.name)}</button>` : "<span></span>"}
      ${next ? `<button type="button" class="hd-ch-nav-btn hd-next" data-nav-to="hadith/${bookId}/${next.n}">${esc(next.name)} ›</button>` : "<span></span>"}
    </nav>`;
  bindNav(main.querySelector(".hd-ch-nav"));

  const list = main.querySelector(".hd-list");
  const moreWrap = main.querySelector(".hd-more-wrap");
  let shown = 0;
  const focusIdx = focusN !== null ? rows.findIndex((h) => h.n === focusN) : -1;

  const drawMore = (upTo) => {
    const end = Math.min(rows.length, Math.max(shown + PAGE, upTo + 1));
    list.insertAdjacentHTML("beforeend", rows.slice(shown, end).map((h) => cardHtml(bk, ch, h)).join(""));
    shown = end;
    moreWrap.innerHTML = shown < rows.length
      ? `<button type="button" class="hd-more">${L("hadithShowMore")} (${rows.length - shown})</button>` : "";
    const mb = moreWrap.querySelector(".hd-more");
    if (mb) mb.addEventListener("click", () => drawMore(shown));
  };
  drawMore(focusIdx);
  applyShow(main);

  main.querySelectorAll(".hd-show-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.getAttribute("data-show");
      setShowPref(k, btn.getAttribute("aria-pressed") !== "true");
      main.querySelectorAll(".hd-show-btn").forEach((b2) => b2.setAttribute("aria-pressed", String(showPrefs()[b2.getAttribute("data-show")])));
      applyShow(main);
    });
  });

  list.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const card = btn.closest(".hd-card");
    const n = Number(card.getAttribute("data-n"));
    const h = rows.find((x) => x.n === n);
    if (!h) return;
    const act = btn.getAttribute("data-act");
    if (act === "save") {
      const on = Hadith.toggleSaved(bookId, ch.n, n, h.en || h.ur);
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", String(on));
      UIComponents.showToast(L(on ? "hadithSavedToast" : "hadithRemovedToast"));
    } else if (act === "share" || act === "copy") {
      const text = shareText(bk, h);
      if (act === "share" && navigator.share) {
        try { await navigator.share({ text }); } catch (_) { /* cancelled */ }
      } else {
        try { await navigator.clipboard.writeText(text); UIComponents.showToast(L("hadithCopied")); } catch (_) { /* no clipboard */ }
      }
    }
  });

  if (focusIdx >= 0) {
    const el = list.querySelector(`.hd-card[data-n="${CSS.escape(String(focusN))}"]`);
    if (el) {
      el.classList.add("is-focus");
      requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
    }
  } else {
    window.scrollTo(0, 0);
  }
}

function applyShow(root) {
  const p = showPrefs();
  root.classList.toggle("hd-hide-ar", !p.ar);
  root.classList.toggle("hd-hide-ur", !p.ur);
  root.classList.toggle("hd-hide-en", !p.en);
}

function cardHtml(bk, ch, h) {
  const saved = Hadith.isSaved(bk.id, h.n);
  return `
    <article class="hd-card" data-n="${h.n}" id="hadith-${String(h.n).replace(".", "-")}">
      <header class="hd-card-head">
        <span class="hd-num">${esc(bk.name)} ${h.n}</span>
        <span class="hd-ref">${L("hadithBookWord")} ${h.refBook}, ${L("hadithWord")} ${h.refHadith}</span>
      </header>
      ${h.ar ? `<p class="hd-ar" lang="ar" dir="rtl">${esc(h.ar)}</p>` : ""}
      ${h.ur ? `<p class="hd-ur" lang="ur" dir="rtl">${esc(h.ur)}</p>` : `<p class="hd-ur hd-missing">${L("hadithNoUrdu")}</p>`}
      ${h.en ? `<p class="hd-en" lang="en">${esc(h.en)}</p>` : `<p class="hd-en hd-missing">${L("hadithNoEnglish")}</p>`}
      ${state.isKiosk ? "" : `<footer class="hd-actions">
        <button type="button" class="hd-act ${saved ? "is-on" : ""}" data-act="save" aria-pressed="${saved}" aria-label="${L("hadithSave")}">${Icons.bookmark(18)}<span>${L("hadithSave")}</span></button>
        <button type="button" class="hd-act" data-act="share" aria-label="${L("share")}">${Icons.share(18)}<span>${L("share")}</span></button>
      </footer>`}
    </article>`;
}

function shareText(bk, h) {
  const p = showPrefs();
  const parts = [];
  if (p.ar && h.ar) parts.push(h.ar);
  if (p.ur && h.ur) parts.push(h.ur);
  if (p.en && h.en) parts.push(h.en);
  if (!parts.length) parts.push(h.en || h.ur || h.ar);
  return `${parts.join("\n\n")}\n\n(${bk.name} ${h.n})\nhttps://basseerah.netlify.app/#hadith/${bk.id}/n/${h.n}`;
}

/* ---------- #hadith/saved ---------- */
async function renderSaved(container) {
  container.innerHTML = shell(L("hadithSaved"), "", "hadith", `<p class="hd-empty">${L("loading")}</p>`);
  bindBack(container);
  let idx;
  try { idx = await Hadith.loadIndex(); } catch (e) { return offline(container); }
  const names = Object.fromEntries(idx.books.map((b) => [b.id, b.name]));
  const list = Hadith.getSaved();
  container.querySelector(".hd-main").innerHTML = list.length
    ? `<div class="hd-saved-list">${list.map((x) => `
        <button type="button" class="hd-result" data-nav-to="hadith/${x.b}/${x.c}/${x.n}">
          <span class="hd-result-ref">${esc(names[x.b] || x.b)} ${x.n}</span>
          <span class="hd-result-text">${esc(x.p || "")}${x.p && x.p.length >= 140 ? "…" : ""}</span>
        </button>`).join("")}</div>`
    : `<p class="hd-empty">${L("hadithSavedEmpty")}</p>`;
  bindNav(container);
}
