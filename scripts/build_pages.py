"""Build data/pages.json: the standard 604-page Madani Mushaf page and juz of
every ayah, so the app can show "Page N · Juz J" and a whole-page view.

Source: fawazahmed0/quran-api info.json (Unlicense / public domain),
https://github.com/fawazahmed0/quran-api — derived from Tanzil metadata.
Output: {"p": [[surah, ayah] start of each page 1..604], "j": [juz of each page]}
Usage: python scripts/build_pages.py <info.json>
"""
import json, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
d = json.load(open(sys.argv[1], encoding="utf-8"))
pages = d["pages"]["references"]
assert len(pages) == 604
starts = [[p["start"]["chapter"], p["start"]["verse"]] for p in pages]
juz_of = {}
for ch in d["chapters"]:
    for v in ch["verses"]:
        juz_of[(ch["chapter"], v["verse"])] = v["juz"]
juz = [juz_of[tuple(s)] for s in starts]
(root / "data/pages.json").write_text(json.dumps({"p": starts, "j": juz}, separators=(",", ":")), encoding="utf-8")
print("pages", len(starts), "last", starts[-1], "juz30 starts page", juz.index(30) + 1)
