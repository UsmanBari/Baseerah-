/* Baseerah — Saved (phone app): bookmarked ayahs, the reader's notes and saved
 * hadith in one place. Routes: #saved, #saved/notes, #saved/hadith */
import { state } from "../core/state.js";
import { t } from "../core/i18n.js";
import { router } from "../core/router.js";
import { Storage } from "../core/storage.js";
import { Hadith } from "../core/hadith.js";
import { Icons } from "../ui/icons.js";
import { UIComponents } from "../ui/components.js";

const L = (k) => t(k, state.lang);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TABS = ["ayahs", "notes", "hadith"];
const BOOK = { bukhari: "Sahih al-Bukhari", muslim: "Sahih Muslim" };
const nameOf = (s) => ((window.BASEERAH_INDEX || [])[s - 1] || {}).nameEn || `Surah ${s}`;

export function renderSavedScreen(container, params = []) {
  const tab = TABS.includes(params[0]) ? params[0] : "ayahs";
  const lists = { ayahs: Storage.getBookmarks(), notes: Storage.getNotes(), hadith: Hadith.getSaved() };
  const label = { ayahs: L("savedAyahs"), notes: L("savedNotes"), hadith: L("hadithTitle") };
  const icon = { ayahs: Icons.bookmark(40), notes: Icons.note(40), hadith: Icons.scroll(40) };

  const row = (open, ref, text, dir, del) => `
    <li class="sv-item">
      <button type="button" class="sv-open" data-open="${open}">
        <span class="sr-ref">${esc(ref)}</span>
        ${text ? `<span class="sv-text ${dir === "ar" ? "sv-ar" : ""}" ${dir === "ar" ? 'lang="ar" dir="rtl"' : 'dir="auto"'}>${esc(text)}</span>` : ""}
      </button>
      <button type="button" class="sv-del" data-del="${del}" aria-label="${L("savedRemove")} ${esc(ref)}">${Icons.trash(18)}</button>
    </li>`;
  const items = {
    ayahs: () => lists.ayahs.map((b) => row(`quran/${b.surah}/${b.ayah}`, `${nameOf(b.surah)} ${b.surah}:${b.ayah}`, b.preview, "ar", `${b.surah}:${b.ayah}`)),
    notes: () => lists.notes.map((n) => row(`quran/${n.surah}/${n.ayah}`, `${nameOf(n.surah)} ${n.surah}:${n.ayah}`, n.text, "", `${n.surah}:${n.ayah}`)),
    hadith: () => lists.hadith.map((h) => row(`hadith/${h.b}/${h.c}/${h.n}`, `${BOOK[h.b]} ${h.n}`, h.p, "", `${h.b}:${h.c}:${h.n}`))
  }[tab]();

  container.innerHTML = `
    <div class="screen active screen-saved" dir="ltr">
      <header class="settings-page-header sr-header">
        <div class="sr-top">
          <button type="button" class="btn-header-back settings-back" aria-label="${L("home")}">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
            <span>${L("home")}</span>
          </button>
          <h1 class="settings-page-title">${L("savedTitle")}</h1>
        </div>
        <div class="sr-tabs" role="tablist" aria-label="${L("savedTitle")}">
          ${TABS.map((x) => `<button type="button" role="tab" class="sr-tab ${x === tab ? "active" : ""}" aria-selected="${x === tab}" data-tab="${x}">${label[x]}${lists[x].length ? ` <b>${lists[x].length}</b>` : ""}</button>`).join("")}
        </div>
      </header>
      <main class="sr-main">
        ${items.length ? `<ul class="sv-list">${items.join("")}</ul>` : `<div class="sr-empty">${icon[tab]}<p>${L(`savedEmpty_${tab}`)}</p><small>${L(`savedHint_${tab}`)}</small></div>`}
      </main>
    </div>`;

  container.querySelector(".btn-header-back").addEventListener("click", () => router.navigate("home"));
  container.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
    const x = b.getAttribute("data-tab");
    history.replaceState(history.state, "", x === "ayahs" ? "#saved" : `#saved/${x}`);
    renderSavedScreen(container, [x]);
  }));
  container.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => router.navigate(b.getAttribute("data-open"))));
  container.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
    const id = b.getAttribute("data-del").split(":");
    // Removing is one tap, so it can also be undone with one tap.
    let undo;
    if (tab === "ayahs") {
      const old = lists.ayahs.find((x) => x.surah === Number(id[0]) && x.ayah === Number(id[1]));
      Storage.removeBookmark(id[0], id[1]);
      undo = () => Storage.addBookmark(old.surah, old.ayah, old.surahNameAr, old.surahNameEn, old.preview);
    } else if (tab === "notes") {
      const old = lists.notes.find((x) => x.surah === Number(id[0]) && x.ayah === Number(id[1]));
      Storage.setNote(id[0], id[1], "");
      undo = () => Storage.setNote(old.surah, old.ayah, old.text);
    } else {
      const old = lists.hadith.find((x) => x.b === id[0] && x.n === Number(id[2]));
      Hadith.toggleSaved(old.b, old.c, old.n);
      undo = () => Hadith.toggleSaved(old.b, old.c, old.n, old.p);
    }
    renderSavedScreen(container, [tab]);
    UIComponents.showToast(L("savedRemoved"), { action: L("undo"), onAction: () => { undo(); if (container.querySelector(".screen-saved")) renderSavedScreen(container, [tab]); } });
  }));
}
