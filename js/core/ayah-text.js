/* Baseerah — the Arabic of one ayah without its closing end-of-ayah glyph.
 * The source text ends each ayah with a font-specific mark that only the Quran
 * reader draws properly; elsewhere it shows up as a stray circle. */
export function ayahText(ayah) {
  if (!ayah) return "";
  const words = Array.isArray(ayah.words) ? ayah.words.map((w) => w.ar).filter(Boolean) : [];
  if (words.length) return words.join(" ");
  return String(ayah.arFull || "").replace(/[\s\uE000-\uF8FF\u0660-\u0669\u06DD\u06DE]+$/, "");
}
