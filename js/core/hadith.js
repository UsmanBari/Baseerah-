/* Baseerah — Hadith data (Sahih al-Bukhari, Sahih Muslim)
 * Text from fawazahmed0/hadith-api (public domain), unchanged; built by
 * scripts/build_hadith.py into data/hadith/. Each chapter file holds rows
 * [number, arabic, urdu, english, refBook, refHadith]. */

const BASE = "./data/hadith";
const SAVED_KEY = "baseerah_hadith_saved";
let indexPromise = null;
const chapterCache = new Map();

export const HADITH_BOOKS = ["bukhari", "muslim"];

export const Hadith = {
  loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch(`${BASE}/index.json`).then((r) => {
        if (!r.ok) throw new Error("hadith index " + r.status);
        return r.json();
      }).catch((e) => { indexPromise = null; throw e; });
    }
    return indexPromise;
  },

  async book(id) {
    const idx = await this.loadIndex();
    return idx.books.find((b) => b.id === id) || null;
  },

  async chapter(bookId, n) {
    const key = `${bookId}/${n}`;
    if (!chapterCache.has(key)) {
      const p = fetch(`${BASE}/${bookId}/${n}.json`).then((r) => {
        if (!r.ok) throw new Error("hadith chapter " + r.status);
        return r.json();
      }).then((rows) => rows.map(toHadith))
        .catch((e) => { chapterCache.delete(key); throw e; });
      chapterCache.set(key, p);
    }
    return chapterCache.get(key);
  },

  /** Which chapter holds hadith number `num` in a book (numbers are in order by chapter). */
  async chapterOf(bookId, num) {
    const b = await this.book(bookId);
    if (!b) return null;
    const hit = b.chapters.find((c) => num >= c.first && num <= c.last);
    if (hit) return hit.n;
    // Numbers that sit between two chapters: try the chapters around it.
    for (const c of b.chapters) {
      const rows = await this.chapter(bookId, c.n);
      if (rows.some((h) => h.n === num)) return c.n;
    }
    return null;
  },

  /**
   * Searches one book (all chapters, loaded one by one). Matches English,
   * Urdu, Arabic (Arabic and Urdu without diacritics). onProgress(done, total).
   */
  async search(bookId, query, { limit = 60, onProgress, signal } = {}) {
    const b = await this.book(bookId);
    const q = normalise(query);
    if (!b || q.length < 2) return [];
    const words = q.split(" ").filter(Boolean);
    const out = [];
    let done = 0;
    for (const c of b.chapters) {
      if (signal && signal.aborted) break;
      const rows = await this.chapter(bookId, c.n);
      for (const h of rows) {
        const hay = h._norm || (h._norm = normalise(`${h.en} ${h.ur} ${h.ar}`));
        if (words.every((w) => hay.includes(w))) {
          out.push({ ...h, chapter: c.n, chapterName: c.name });
          if (out.length >= limit) { onProgress && onProgress(b.chapters.length, b.chapters.length); return out; }
        }
      }
      done++;
      if (onProgress) onProgress(done, b.chapters.length);
    }
    return out;
  },

  getSaved() {
    try {
      const v = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
      return Array.isArray(v) ? v.filter((x) => x && HADITH_BOOKS.includes(x.b) && typeof x.n === "number") : [];
    } catch (_) { return []; }
  },
  isSaved(b, n) { return this.getSaved().some((x) => x.b === b && x.n === n); },
  toggleSaved(b, c, n, preview = "") {
    const list = this.getSaved();
    const i = list.findIndex((x) => x.b === b && x.n === n);
    if (i >= 0) list.splice(i, 1);
    else list.unshift({ b, c, n, p: String(preview).slice(0, 140), at: Date.now() });
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 500))); } catch (_) { /* storage full */ }
    return i < 0;
  }
};

function toHadith(r) {
  return { n: r[0], ar: r[1] || "", ur: r[2] || "", en: r[3] || "", refBook: r[4], refHadith: r[5] };
}

/** Lower-case, strip Arabic diacritics and tatweel, unify alef/yeh forms, squash spaces. */
export function normalise(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")      // diacritics, tatweel
    .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")                // alef forms -> plain alef
    .replace(/[\u0649\u064A]/g, "\u06CC")                              // Arabic yeh, alef maqsura -> Urdu yeh
    .replace(/\u0643/g, "\u06A9")                                       // Arabic kaf -> Urdu kaf
    .replace(/[`'’‘"“”(),.:;!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
