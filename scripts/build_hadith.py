#!/usr/bin/env python3
"""Build Baseerah's Hadith data (Sahih al-Bukhari and Sahih Muslim).

Source: fawazahmed0/hadith-api (public domain, Unlicense),
https://github.com/fawazahmed0/hadith-api  (branch "1", folder editions/).
Editions used, text kept exactly as published:
  Arabic  : ara-bukhari, ara-muslim   (with tashkeel)
  Urdu    : urd-bukhari, urd-muslim
  English : eng-bukhari (Muhsin Khan), eng-muslim (Abdul Hamid Siddiqui)

Usage:
  # download the six full edition files (e.g. eng-bukhari.json) into one folder, then
  python scripts/build_hadith.py /path/to/editions

Writes:
  data/hadith/index.json                  books, chapters, hadith ranges
  data/hadith/<book>/<chapter>.json       [[number, ar, ur, en, refBook, refHadith], ...]
  netlify/lib/hadith-en.mjs               short English hadith for the daily notification
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOOKS = [
    ("bukhari", "Sahih al-Bukhari", "صحیح بخاری", "Muhsin Khan"),
    ("muslim", "Sahih Muslim", "صحیح مسلم", "Abdul Hamid Siddiqui"),
]
def load(folder, name):
    with open(os.path.join(folder, f"{name}.json"), encoding="utf-8") as f:
        return json.load(f)


def num(n):
    return int(n) if float(n).is_integer() else n


def main(folder):
    out_dir = os.path.join(ROOT, "data", "hadith")
    os.makedirs(out_dir, exist_ok=True)
    index = {"source": "fawazahmed0/hadith-api (public domain)", "books": []}

    for book, name_en, name_ur, translator in BOOKS:
        en = load(folder, f"eng-{book}")
        ur = load(folder, f"urd-{book}")
        ar = load(folder, f"ara-{book}")
        E = {h["hadithnumber"]: h for h in en["hadiths"]}
        U = {h["hadithnumber"]: h for h in ur["hadiths"]}
        A = {h["hadithnumber"]: h for h in ar["hadiths"]}
        meta = en["metadata"]

        def chapter_of(n):
            ref = (E.get(n) or {}).get("reference") or (A.get(n) or {}).get("reference") or {}
            if ref.get("book"):
                return ref["book"]
            # A few hadith carry no chapter in the source: place them by the
            # last chapter that starts at or before their number.
            best = 0
            for k, det in sorted(meta["section_details"].items(), key=lambda kv: int(kv[0])):
                if int(k) and 0 < det.get("hadithnumber_first", 0) <= n:
                    best = int(k)
            return best
        os.makedirs(os.path.join(out_dir, book), exist_ok=True)
        chapters = []
        total = 0
        for key, title in sorted(meta["sections"].items(), key=lambda kv: int(kv[0])):
            nums = sorted(n for n in (set(E) | set(A)) if n and chapter_of(n) == int(key))
            rows = []
            for n in nums:
                e, u, a = E.get(n) or {}, U.get(n) or {}, A.get(n) or {}
                ref = e.get("reference") or a.get("reference") or {}
                t_ar, t_ur, t_en = (a.get("text") or "").strip(), (u.get("text") or "").strip(), (e.get("text") or "").strip()
                if not (t_ar or t_en):
                    continue
                rows.append([num(n), t_ar, t_ur, t_en, ref.get("book", int(key)), num(ref.get("hadith", 0))])
            if not rows:
                continue
            with open(os.path.join(out_dir, book, f"{int(key)}.json"), "w", encoding="utf-8") as f:
                json.dump(rows, f, ensure_ascii=False, separators=(",", ":"))
            chapters.append({"n": int(key), "name": title or "Introduction",
                             "first": rows[0][0], "last": rows[-1][0], "count": len(rows)})
            total += len(rows)
        index["books"].append({"id": book, "name": name_en, "nameUr": name_ur,
                               "translator": translator, "count": total, "chapters": chapters})
        print(f"{book}: {total} hadith in {len(chapters)} chapters")

    with open(os.path.join(out_dir, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, separators=(",", ":"))

    build_daily_hadith.main()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
