/* Baseerah — forgiving text matching shared by Quran and Hadith search.
 * People type "yaseen", "ya sin" or "یس", with or without diacritics, on Arabic
 * or Urdu keyboards. Matching happens on a simplified copy of the text; what is
 * shown on screen is always the original text. */

const HAS_ARABIC = /[\u0600-\u06FF\uFB50-\uFEFF]/;
export const isArabicScript = (s) => HAS_ARABIC.test(String(s || ""));

/** Lower-case, no diacritics, one form for each Arabic/Urdu letter, words separated by single spaces. */
export function fold(s) {
  return String(s || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036F\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F\u02B0-\u02FF'’‘`]/g, "")
    .toLowerCase()
    .replace(/\u0671/g, "\u0627")                       // alef wasla
    .replace(/[\u0649\u06CC]/g, "\u064A")               // yeh forms
    .replace(/\u06A9/g, "\u0643")                       // kaf forms
    .replace(/[\u0629\u06C1\u06BE\u06C3\u06D5]/g, "\u0647") // heh forms
    .replace(/(neighb|hon|fav|col|lab|behavi|harb|savi|rum|arm|endeav)our/g, "$1or") // neighbour = neighbor
    .replace(/[^a-z0-9\u0621-\u064A\u0679-\u06D3]+/g, " ")
    .trim();
}

/** The Quran text writes many long "a" sounds without an alef; compare without them as a last step. */
const noAlef = (s) => s.replace(/\u0627/g, "");

/** Prepares a query once: { text, words, arabic } or null when there is nothing to search. */
export function prepareQuery(q) {
  const text = fold(q);
  if (text.replace(/ /g, "").length < 2) return null;
  return { text, words: text.split(" "), arabic: isArabicScript(text), bare: noAlef(text) };
}

/** 0 = no match; higher = closer (exact phrase > whole words > word beginnings > inside words). */
export function scoreText(foldedText, query) {
  if (!foldedText) return 0;
  const s = ` ${foldedText} `;
  if (s.includes(` ${query.text} `)) return 100;
  if (s.includes(` ${query.text}`)) return 90;
  if (query.arabic && query.bare.replace(/ /g, "").length >= 4 && ` ${noAlef(foldedText)} `.includes(` ${query.bare} `)) return 88;
  if (query.words.every((w) => s.includes(` ${w} `))) return 60;
  if (query.words.every((w) => s.includes(` ${w}`))) return 45;
  if (query.arabic) {
    if (query.words.every((w) => w.length >= 2 && s.includes(w))) return 30;
    if (query.bare.replace(/ /g, "").length >= 3 && noAlef(s).includes(query.bare)) return 20;
  }
  return 0;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function wordHit(word, query) {
  const f = fold(word);
  if (!f) return false;
  return f.split(" ").some((part) => query.words.some((w) =>
    part.startsWith(w) || (query.arabic && ((w.length >= 3 && part.includes(w)) || (noAlef(w).length >= 3 && noAlef(part).includes(noAlef(w)))))));
}

/** Escaped HTML with matching words in <mark>. Long texts are cut around the first match. */
export function highlight(text, query, maxWords = 38) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const hits = words.map((w) => wordHit(w, query));
  let from = 0, to = words.length;
  if (words.length > maxWords) {
    const first = Math.max(0, hits.indexOf(true));
    from = Math.max(0, Math.min(first - 8, words.length - maxWords));
    to = from + maxWords;
  }
  // A whole word is marked, never part of one: Arabic and Urdu letters must stay joined.
  const body = words.slice(from, to).map((w, i) => (hits[from + i] ? `<mark>${esc(w)}</mark>` : esc(w))).join(" ");
  return `${from ? "… " : ""}${body}${to < words.length ? " …" : ""}`;
}

/** Edit distance of 0 or 1 (for surah names typed with one slip). */
export function nearlySame(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let x = a.length - 1, y = b.length - 1;
  while (x >= i && y >= i && a[x] === b[y]) { x--; y--; }
  return x - i <= 0 && y - i <= 0;
}
