/* Baseerah — tap a hadith reference ("Bukhari 789") to read that hadith.
 * Works in the kiosk and the phone app. Text comes unchanged from data/hadith
 * (see js/core/hadith.js). On the phone it also offers "Open in Hadith". */
import { state } from "../core/state.js";
import { t } from "../core/i18n.js";
import { router } from "../core/router.js";
import { Hadith } from "../core/hadith.js";
import { Icons } from "./icons.js";

const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* References in the app's Namaz notes use the standard numbering. Bukhari's
 * matches this app's data. Sahih Muslim's standard (Abdul Baqi) numbers differ
 * from the data's own numbering, so each cited one is mapped here, checked by
 * reading the hadith: 402 = Ibn Mas'ud's tashahhud, 772 = Hudhaifa's night
 * prayer (the ruku and sujood tasbih). */
const MUSLIM_STANDARD_TO_DATA = { 402: 897, 772: 1814 };

/** Turn "Bukhari 722, 789" / "Muslim 772" inside a reference into tappable links. */
export function linkHadithRefs(refText) {
  const text = esc(refText);
  return text.replace(/\b(Bukhari|Muslim) (\d+(?:, \d+)*)/g, (whole, book, nums) => {
    const parts = nums.split(", ").map((n) => {
      const num = Number(n);
      const target = book === "Bukhari" ? num : MUSLIM_STANDARD_TO_DATA[num];
      if (!target) return n;
      const id = book === "Bukhari" ? "bukhari" : "muslim";
      return `<button type="button" class="hadith-ref-link" data-hadith-ref="${id}:${target}" data-hadith-label="${book} ${num}" aria-label="${t("hadithReadRef", state.lang)} ${book} ${num}">${Icons.scroll(14)}<span>${book} ${n}</span></button>`;
    });
    // Linked numbers become chips; numbers we can't open stay as plain text.
    return parts.map((x) => (x.startsWith("<button") ? x : `${book} ${x}`)).join(" ");
  });
}

export async function openHadithSheet(bookId, n, label) {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay active hadith-sheet-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", label);
  const isUr = state.lang === "ur";
  overlay.innerHTML = `
    <div class="modal-card hadith-sheet" dir="ltr">
      <div class="hadith-sheet-head">
        <div>
          <span class="hadith-sheet-kicker">${t("hadithWord", state.lang)}</span>
          <h3>${esc(label)}</h3>
        </div>
        <button type="button" class="btn-close" aria-label="${t("close", state.lang)}">${Icons.close(18)}</button>
      </div>
      <div class="hadith-sheet-body"><p class="hd-empty">${t("loading", state.lang)}</p></div>
    </div>`;
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  overlay.addEventListener("click", (e) => { if (e.target === overlay || e.target.closest(".btn-close")) close(); });
  document.addEventListener("keydown", onKey);
  document.body.appendChild(overlay);

  const body = overlay.querySelector(".hadith-sheet-body");
  try {
    const bk = await Hadith.book(bookId);
    const ch = await Hadith.chapterOf(bookId, n);
    const rows = ch !== null ? await Hadith.chapter(bookId, ch) : [];
    const h = rows.find((x) => x.n === n);
    if (!h) throw new Error("not found");
    const chapter = bk.chapters.find((c) => c.n === ch);
    body.innerHTML = `
      <p class="hadith-sheet-book">${esc(bk.name)} · ${esc(chapter ? chapter.name : "")}</p>
      ${h.ar ? `<p class="hd-ar" lang="ar" dir="rtl">${esc(h.ar)}</p>` : ""}
      ${h.ur ? `<p class="hd-ur" lang="ur" dir="rtl">${esc(h.ur)}</p>` : ""}
      ${h.en ? `<p class="hd-en" lang="en">${esc(h.en)}</p>` : ""}
      ${state.isKiosk ? "" : `<button type="button" class="hd-btn-primary hadith-sheet-open">${Icons.scroll(18)} <span>${t("hadithOpenFull", state.lang)}</span></button>`}`;
    const open = body.querySelector(".hadith-sheet-open");
    if (open) open.addEventListener("click", () => { close(); router.navigate(`hadith/${bookId}/${ch}/${n}`); });
    body.scrollTop = 0;
  } catch (e) {
    body.innerHTML = `<p class="hd-empty">${t("hadithOffline", state.lang)}</p>`;
  }
  if (isUr) overlay.querySelector(".hadith-sheet").setAttribute("lang", "ur");
}

// One listener for every hadith link in the app.
if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => {
    const link = e.target.closest && e.target.closest("[data-hadith-ref]");
    if (!link) return;
    e.preventDefault();
    e.stopPropagation();
    const [book, num] = link.getAttribute("data-hadith-ref").split(":");
    openHadithSheet(book, Number(num), `Sahih ${link.getAttribute("data-hadith-label")}`.replace("Sahih Bukhari", "Sahih al-Bukhari"));
  });
}
