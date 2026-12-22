/* Baseerah — Quran search: surah names (forgiving spelling), references
 * (2:255, "baqarah 255", "juz 5", "bukhari 13") and the text of every ayah in
 * Arabic, Urdu and English. Works offline from data/search_text.js. */
import { fold, prepareQuery, scoreText, nearlySame } from "./text-match.js";

const RECENT_KEY = "baseerah_recent_searches";
let indexPromise = null;
let rows = null;

/** Other names the same surahs are commonly known by. */
const ALSO_CALLED = {
  1: ["Fatiha", "Alhamd"], 9: ["Tauba", "Baraat"], 17: ["Bani Israel"], 36: ["Yaseen", "یسین"], 40: ["Mumin", "Momin"],
  41: ["Ha Mim Sajdah"], 47: ["Qital"], 76: ["Dahr"], 94: ["Inshirah", "Alam Nashrah"], 96: ["Iqra"],
  111: ["Lahab"], 112: ["Tauheed"]
};

/** Latin spelling reduced to its sound: Yaseen = Ya-Sin, Rehman = Ar-Rahman. */
function sound(name) {
  return fold(name)
    .replace(/^(surah|surat|soorah|sura)\s+/, "")
    .replace(/^(al|an|ar|as|ash|at|ad|adh|az)\s+(?=\S)/, "")
    .replace(/ /g, "")
    .replace(/ee|ii/g, "i").replace(/oo|ou/g, "u").replace(/aa/g, "a")
    .replace(/o/g, "u").replace(/e/g, "a").replace(/([a-z])\1+/g, "$1").replace(/h$/, "");
}

let names = null;
function surahNames() {
  if (names) return names;
  const list = window.BASEERAH_INDEX || [];
  if (!list.length) return [];
  names = list.map((s) => ({
    s,
    sounds: [s.nameEn, ...(ALSO_CALLED[s.number] || []).filter((n) => /[a-z]/i.test(n))].flatMap((n) => {
      const full = fold(n).replace(/ /g, "").replace(/ee|ii/g, "i").replace(/oo|ou/g, "u").replace(/aa/g, "a").replace(/o/g, "u").replace(/e/g, "a").replace(/([a-z])\1+/g, "$1").replace(/h$/, "");
      return [sound(n), full];
    }),
    ar: fold(s.nameAr), arBare: fold(s.nameAr).replace(/^ال/, ""),
    arMore: (ALSO_CALLED[s.number] || []).filter((n) => !/[a-z]/i.test(n)).map(fold)
  }));
  return names;
}

/** Surahs matching a typed name or number, best first. */
export function findSurahs(query) {
  const q = fold(query).replace(/^(surah|surat|soorah|sura|سوره|سورت)\s+/, "");
  if (!q) return [];
  const all = surahNames();
  if (/^\d+$/.test(q)) {
    const n = Number(q);
    return all.filter((x) => String(x.s.number).startsWith(q)).sort((a, b) => (b.s.number === n) - (a.s.number === n) || a.s.number - b.s.number).map((x) => x.s);
  }
  const qs = sound(q);
  const scored = [];
  for (const x of all) {
    let score = 0;
    if (/[a-z]/.test(q)) {
      if (qs) for (const name of x.sounds) {
        if (name === qs) score = Math.max(score, 100);
        else if (name.startsWith(qs)) score = Math.max(score, 80);
        else if (qs.length >= 3 && name.includes(qs)) score = Math.max(score, 50);
        else if (qs.length >= 5 && nearlySame(name, qs)) score = Math.max(score, 40);
      }
    } else {
      const bare = q.replace(/^ال/, "");
      if (x.ar === q || x.arBare === bare || x.arMore.includes(q)) score = 100;
      else if (bare && x.arBare.startsWith(bare)) score = 80;
      else if (bare.length >= 3 && x.arBare.includes(bare)) score = 50;
    }
    if (score) scored.push([score, x.s]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].number - b[1].number).map((x) => x[1]);
}

/** A direct place to open: { type, route, title, sub } or null. */
export function findReference(query) {
  const raw = fold(String(query).replace(/[:/.\-]/g, " ")).replace(/[\u0660-\u0669\u06F0-\u06F9]/g, "");
  let m = raw.match(/^(sahih\s+)?(al\s+)?(bukhari|muslim)\s+(\d{1,5})$/);
  if (m) return { type: "hadith", book: m[3], number: Number(m[4]), route: `hadith/${m[3]}/n/${Number(m[4])}` };
  m = raw.match(/^(juz|para|parah|sipara)\s+(\d{1,2})$/);
  if (m) {
    const n = Number(m[2]);
    const meta = (window.BASEERAH_METADATA && window.BASEERAH_METADATA.juzs) || window.BASEERAH_JUZ || [];
    const j = meta.find((x) => x.number === n);
    return j ? { type: "juz", number: n, surah: j.start.surah, ayah: j.start.ayah, route: `quran/${j.start.surah}/${j.start.ayah}` } : null;
  }
  if (/^(ayat|ayah|ayat ul|ayatul|ayat al|aayatul)?\s*(ul|al)?\s*kursi$/.test(raw)) return ayahRef(2, 255);
  m = raw.match(/^(?:surah |surat )?(\d{1,3}) (?:ayah |ayat )?(\d{1,3})$/);
  if (m) return ayahRef(Number(m[1]), Number(m[2]));
  m = raw.match(/^(.*?[a-z\u0621-\u06D3])\s+(?:ayah |ayat |verse )?(\d{1,3})$/);
  if (m) {
    const s = findSurahs(m[1])[0];
    if (s) return ayahRef(s.number, Number(m[2]));
  }
  return null;
}

function ayahRef(s, a) {
  const info = (window.BASEERAH_INDEX || [])[s - 1];
  if (!info || a < 1 || a > info.ayahCount) return null;
  return { type: "ayah", surah: s, ayah: a, route: `quran/${s}/${a}` };
}

export function loadSearchIndex() {
  if (rows) return Promise.resolve(rows);
  if (!indexPromise) {
    indexPromise = new Promise((resolve, reject) => {
      const done = () => {
        rows = (window.BASEERAH_SEARCH_INDEX || []).map((r) => ({ s: r.s, a: r.a, ar: r.ar, ur: r.ur, en: r.en, fEn: fold(r.en), fUr: fold(r.ur), fAr: fold(r.ar) }));
        resolve(rows);
      };
      if (window.BASEERAH_SEARCH_INDEX) return done();
      const load = (src, ok, fail) => {
        const script = document.createElement("script");
        script.src = src;
        script.onload = ok;
        script.onerror = () => { script.remove(); fail(); };
        document.head.appendChild(script);
      };
      const OLD = "data/search_index.js"; // shortened translations; may still be saved on this device
      load("data/search_text.js", () => {
        done();
        if (typeof caches !== "undefined") caches.open("baseerah-quran-text-v1").then((c) => c.delete(OLD)).catch(() => { /* nothing saved */ });
      }, () => load(OLD, done, () => { indexPromise = null; reject(new Error("search index")); }));
    });
  }
  return indexPromise;
}

/** Ayahs whose Arabic, Urdu or English matches: [{ s, a, field, text }], best first. */
export async function searchAyahs(query) {
  const q = prepareQuery(query);
  if (!q) return [];
  const all = await loadSearchIndex();
  const out = [];
  for (const r of all) {
    let score, field;
    if (q.arabic) {
      const ar = scoreText(r.fAr, q), ur = scoreText(r.fUr, q);
      field = ar >= ur ? "ar" : "ur";
      score = Math.max(ar, ur);
    } else {
      field = "en";
      score = scoreText(r.fEn, q);
    }
    if (score) out.push({ s: r.s, a: r.a, field, score, ur: r.ur, en: r.en, ar: r.ar });
  }
  return out.sort((x, y) => y.score - x.score || x.s - y.s || x.a - y.a);
}

export const RecentSearches = {
  get() {
    try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 8) : []; } catch (_) { return []; }
  },
  add(q) {
    const text = String(q).trim().slice(0, 80);
    if (text.length < 2) return;
    const low = text.toLowerCase();
    // Typing "merc" then "mercy" should leave one entry, not two.
    const list = this.get().filter((x) => x.toLowerCase() !== low && !low.startsWith(x.toLowerCase()));
    try { localStorage.setItem(RECENT_KEY, JSON.stringify([text, ...list].slice(0, 8))); } catch (_) { /* storage full */ }
  },
  clear() { try { localStorage.removeItem(RECENT_KEY); } catch (_) { /* nothing to clear */ } }
};
