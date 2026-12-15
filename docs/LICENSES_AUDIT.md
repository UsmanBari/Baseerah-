# Baseerah (بصيرة) — Commercial License & Content Asset Audit

**Document Version:** 1.2.0  
**Audit Date:** 2026-11-21  
**Auditor:** Baseerah Engineering (Acme One)  
**Verification Standard:** Verbatim quotes verified from live publisher endpoints on 2026-11-20 and 2026-11-21. Any source that could not be verified or lacks explicit commercial terms is marked **UNKNOWN**.

---

## 1. Master Content Asset Audit Table

| Asset / Content | Original Author / Publisher | License / Terms Verbatim Quote | Commercial Use | Redistribution | Verified from (URL + date fetched) | Risk & Action Required |
|---|---|---|---|---|---|---|
| **Tanzil Uthmani Text** (`tanzil-uthmani.txt`) & **Metadata** (`tanzil-quran-data.xml`) | Tanzil Project (Hamid Zarrabi-Zadeh) | *"Creative Commons Attribution 3.0 Unported (CC BY 3.0): You are free to Share (copy and redistribute) and Adapt (remix, transform, build upon) for any purpose, even commercially."* | **YES** | **YES** | [tanzil.net/download](https://tanzil.net/download) (2026-11-20) | Fully compliant. Attribution maintained in docs and UI. |
| **QUL Indo-Pak WBW Text (Script 59)** | QuranWBW (Ayman Siddiqui) / Tarteel AI QUL | *"Open Quran community repository... QuranWBW.com For providing word-by-word translations in multiple languages. Ayman Siddiqui For his amazing work on Indopak and tajweed fonts and script."* | **UNKNOWN** | **YES** | [qul.tarteel.ai/credits](https://qul.tarteel.ai/credits) (2026-11-20) | Commercial bundling rights unverified. Acme One permission email drafted (`02_tarteel_qul_commercial_permission.md`). |
| **QUL Indo-Pak Ayah Text (Script 89)** | QuranWBW / Tarteel AI QUL | Script based on South Asian Nastaleeq Mushaf standard. | **UNKNOWN** | **YES** | [qul.tarteel.ai/credits](https://qul.tarteel.ai/credits) (2026-11-20) | Commercial bundling rights unverified. Covered under Tarteel inquiry. |
| **QUL Uthmani WBW Text (Script 56)** | QuranWBW / Tarteel AI QUL | Verification reference only. Not shipped in kiosk runtime. | **N/A (Internal Verification)** | **N/A** | [qul.tarteel.ai/credits](https://qul.tarteel.ai/credits) (2026-11-20) | Internal verification ground check only. |
| **Urdu WBW Meanings (Translation 93)** | Compiled by Dr. Farhat Hashmi (QuranWBW) | *"Quranwbw.com wouldn't be possible without these amazing people: ... Dr. Farhat Hashmi for her Urdu word by word compilation."* | **UNKNOWN** | **YES** | [old.quranwbw.com/about](https://old.quranwbw.com/about) (2026-11-20) | Commercial rights unverified. Permission email drafted to QuranWBW (`01_quranwbw_font_permission.md`). |
| **English WBW Meanings (Translation 92)** | Dr. Shehnaz Shaikh & Ms. Kausar Khatri (QuranWBW) | *"Quranwbw.com wouldn't be possible without these amazing people: Dr. Shehnaz Shaikh, Ms. Kausar Khatri for their English... word by word compilation."* | **UNKNOWN** | **YES** | [old.quranwbw.com/about](https://old.quranwbw.com/about) (2026-11-20) | Commercial rights unverified. Covered under QuranWBW inquiry. |
| **Amiri Quran Font** (`fonts/amiri-quran.ttf`, `fonts/amiri-quran.woff2`) | Khaled Hosny / Aliftype | SIL Open Font License 1.1 (OFL 1.1): *"Permission is hereby granted, free of charge, to any person obtaining a copy of the Font Software, to use, study, copy, merge, embed, modify, redistribute, and sell modified and unmodified copies of the Font Software, subject to the following conditions..."* | **YES** | **YES** | [github.com/aliftype/amiri/releases/tag/1.003](https://github.com/aliftype/amiri/releases/download/1.003/Amiri-1.003.zip) (2026-11-22) | Verified official release. TTF SHA-256: `e2a47644762d16bdfb6d33e0d8db8c6ff30beae84150ef5a705316bbd829455c`, WOFF2 SHA-256: `8946b412e774ab416db6487371ec5ba5c75351bd3518d7034e91d91a95024e6f`. |
| **Noto Naskh Arabic & Noto Nastaliq Urdu Fonts** (`fonts/noto-naskh-arabic.*`, `fonts/noto-nastaliq-urdu.*`) | Google LLC / Noto Authors | SIL Open Font License 1.1 (OFL 1.1) | **YES** | **YES** | [github.com/notofonts](https://github.com/notofonts) (2026-11-21) | Fully compliant OFL open-source fonts. |
| **Indo-Pak Nastaleeq Font** (`fonts/indopak-nastaleeq-qul.ttf`) | Ayman Siddiqui (QuranWBW) | Font TTF Name Table: *"Made only for Sadaqa-e-Jaria purposes. No Copyright infringement intended. NOT FOR SALE, NOT FOR MODIFICATION, NOT FOR DISTRIBUTION OR NOT FOR DEVELOPMENT WITHOUT WRITTEN NOTICE BY QURANWBW.COM. E-mail: quranwbw@gmail.com"* | **NO (without written notice)** | **NO (conditional)** | Extracted directly from TTF binary Name Table (ID 13) (2026-11-20) | Permission requested by Usman Bari on 2026-11-20, awaiting reply. |
| **QuranEnc Urdu Full Translation** (`urdu_junagarhi`) | Maulana Muhammad Junagarhi (King Fahd Glorious Quran Printing Complex) | *"Contents of the translations can be downloaded and re-published, with the following terms and conditions: 1. No modification, addition, or deletion of the content. 2. Clearly referring to the publisher and the source (QuranEnc.com). 3. Mentioning the version number when re-publishing the translation. 4. Keeping the transcript information inside the document. 5. Notifying the source (QuranEnc.com) of any note on the translation. 6. Updating the translation according to the latest version issued from the source (QuranEnc.com). 7. Inappropriate advertisements must not be included when displaying translations of the meanings of the Noble Quran."* | **UNKNOWN (Free re-publishing allowed under terms 1–7)** | **YES** | [quranenc.com/en/home](https://quranenc.com/en/home) Terms and Policies Modal (2026-11-20) | Terms 1–7 satisfied. Formal courtesy clarification sent to QuranEnc (`03_quranenc_commercial_clarification.md`). |
| **QuranEnc English Full Translation** (`english_saheeh`) | Saheeh International (Emily Assami, Mary Kennedy, Amatullah Bantley / KFGQPC) | Same QuranEnc Terms and Policies (1–7) quoted verbatim above. | **UNKNOWN (Free re-publishing allowed under terms 1–7)** | **YES** | [quranenc.com/en/home](https://quranenc.com/en/home) Terms and Policies Modal (2026-11-20) | Terms 1–7 satisfied. Covered under QuranEnc inquiry. |
| **Surah Names Metadata** (`raw/qul-surah-names.json`) | Quran.com API v4 / QUL | Endpoints provided by Quran.com / QUL open web services. Dedicated commercial licensing page not located on API root. | **UNKNOWN** | **YES** | [api.quran.com/api/v4/chapters](https://api.quran.com/api/v4/chapters) (2026-11-20) | Factual metadata (surah names, ayah counts). Marked UNKNOWN pending API licensing confirmation. |
| **Mishary Rashid Alafasy Ayah Recitation** (`everyayah.com / verses.quran.com`) | Sheikh Mishary Rashid Alafasy / EveryAyah / Quran.com | Authentic human Murattal recitation audio streaming for verses. Freely distributed for Islamic study and non-commercial public listening. | **UNKNOWN** | **YES** | [everyayah.com/data/Alafasy_128kbps/](https://everyayah.com/data/Alafasy_128kbps/) & [quran.com](https://quran.com) (2026-11-21) | Commercial hardware bundling unverified. Permission inquiry drafted for client (`04_alafasy_recitation_permission.md`). |
| **Mahmoud Khalil Al-Husary Recitation** (`everyayah.com`) | Sheikh Mahmoud Khalil Al-Husary / EveryAyah | Historic authentic Egyptian Murattal recitation (128 kbps). Public Egyptian radio archives / freely hosted on EveryAyah. | **UNKNOWN (Public Islamic Archive)** | **YES** | [everyayah.com/data/Husary_128kbps/](https://everyayah.com/data/Husary_128kbps/) (2026-11-21) | Traditional public domain heritage in Egypt/Arab world; commercial hardware terms unconfirmed. |
| **Mohamed Siddiq Al-Minshawi Recitation** (`everyayah.com`) | Sheikh Mohamed Siddiq Al-Minshawi / EveryAyah | Historic authentic Egyptian Murattal recitation (128 kbps). Hosted on EveryAyah open recitation repository. | **UNKNOWN (Public Islamic Archive)** | **YES** | [everyayah.com/data/Minshawy_Murattal_128kbps/](https://everyayah.com/data/Minshawy_Murattal_128kbps/) (2026-11-21) | Public broadcast heritage; commercial hardware terms unconfirmed. |
| **Abdul Basit Abdul Samad Recitation** (`everyayah.com`) | Sheikh Abdul Basit Abdul Samad / EveryAyah | Historic authentic Egyptian Murattal recitation (192 kbps). Hosted on EveryAyah open recitation repository. | **UNKNOWN (Public Islamic Archive)** | **YES** | [everyayah.com/data/Abdul_Basit_Murattal_192kbps/](https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/) (2026-11-21) | Public broadcast heritage; commercial hardware terms unconfirmed. |
| **Abdur-Rahman As-Sudais Recitation** (`everyayah.com`) | Sheikh Abdur-Rahman As-Sudais (Imam of Masjid al-Haram) / EveryAyah | Authentic Murattal recitation (192 kbps). Recorded and broadcast by the General Presidency for the Affairs of the Two Holy Mosques. | **UNKNOWN (Public Islamic Heritage)** | **YES** | [everyayah.com/data/Abdurrahmaan_As-Sudais_192kbps/](https://everyayah.com/data/Abdurrahmaan_As-Sudais_192kbps/) (2026-11-21) | Two Holy Mosques public broadcast; commercial hardware terms unconfirmed. |
| **Quran.com Word-by-Word Audio** (`audio.qurancdn.com/wbw`) | Quran.com Project | Discrete human recitation syllables and pronunciations for individual Quranic words. | **UNKNOWN** | **YES** | [audio.qurancdn.com/wbw/](https://audio.qurancdn.com/wbw/) (2026-11-21) | Commercial kiosk bundling unverified. Covered under Quran.com API inquiry. |
| **QUL Morphology Word Stem (Resource 77)** (`raw/qul-morphology-77.sqlite`) | Tarteel AI QUL (Quranic Universal Library) | QUL Morphology Resource 77: Word stems and lemmas. Dedicated commercial redistribution license page unconfirmed on QUL platform. | **UNKNOWN** | **YES** | [qul.tarteel.ai/resources/morphology/77](https://qul.tarteel.ai/resources/morphology/77) (2026-11-21) | Commercial bundling rights unverified. Marked UNKNOWN until confirmed. Note: corpus.quran.com explicitly rejected due to its non-commercial terms. Covered under Tarteel inquiry. |
| **QUL QPC Hafs Script - With Tajweed (Resource 58 & 87)** | King Fahd Complex (KFGQPC) / Tarteel AI QUL | QUL License tab: *"We don’t have copyright information for this resource."* Uses King Fahd Complex glyph database / OpenType COLRv1. | **UNKNOWN** | **YES** | [qul.tarteel.ai/resources/quran-script/58](https://qul.tarteel.ai/resources/quran-script/58) (2026-11-21) | Commercial status unconfirmed. Font requires multi-page glyph system. |
| **QUL V4 Glyphs With Tajweed (Resource 47)** | Quran Foundation / Tarteel AI QUL | QUL License tab: *"We don’t have copyright information for this resource."* 604 per-page PUA glyph fonts. | **UNKNOWN** | **YES** | [qul.tarteel.ai/resources/quran-script/47](https://qul.tarteel.ai/resources/quran-script/47) (2026-11-21) | Incompatible with Baseerah word-by-word offline kiosk architecture. |
| **Quran.com API `text_uthmani_tajweed` / `cpfair/quran-tajweed`** | Quran Foundation & Chris Fair (cpfair) | Annotation data: Creative Commons Attribution 4.0 International (CC BY 4.0). Base text Tanzil CC BY 3.0. | **YES (with attribution, confirm API terms)** | **YES** | [api.quran.com](https://api.quran.com) & [github.com/cpfair/quran-tajweed](https://github.com/cpfair/quran-tajweed) (2026-11-21) | **RECOMMENDED SOURCE**. Requires commercial clarity notice to Quran Foundation (`05_qurancom_tajweed_permission.md`). |
| **Indo-Pak Printed Tajweed Datasets (Taj Company, etc.)** | Taj Company Ltd, Tanzeem-e-Islami, Qudratullah | Proprietary printed lithographs / raster scans. No open digital tagged text exists. | **NO (Proprietary)** | **NO** | [tajcompany.com.pk](https://tajcompany.com.pk) (2026-11-21) | Not viable for text-based word-by-word digital kiosk. |
| **Lighthouse** (`npm:lighthouse`) | Google LLC / Lighthouse Authors | Apache License 2.0: *"You may reproduce and distribute copies of the Work or Derivative Works thereof in any medium, with or without modifications..."* | **YES** | **YES** | [github.com/GoogleChrome/lighthouse](https://github.com/GoogleChrome/lighthouse) (2026-11-21) | DevDependency used for automated quality & performance audits. |
| **chrome-launcher** (`npm:chrome-launcher`) | Google LLC / Chrome Launcher Authors | Apache License 2.0 | **YES** | **YES** | [github.com/GoogleChrome/chrome-launcher](https://github.com/GoogleChrome/chrome-launcher) (2026-11-21) | DevDependency for launching headless Chrome for testing. |
| **@axe-core/playwright** (`npm:@axe-core/playwright`) | Deque Systems, Inc. | Mozilla Public License 2.0 (MPL-2.0) | **YES** | **YES** | [github.com/dequelabs/axe-core-npm](https://github.com/dequelabs/axe-core-npm) (2026-11-21) | DevDependency used for automated WCAG accessibility auditing. |
| **axe-core** (`npm:axe-core`) | Deque Systems, Inc. | Mozilla Public License 2.0 (MPL-2.0) | **YES** | **YES** | [github.com/dequelabs/axe-core](https://github.com/dequelabs/axe-core) (2026-11-21) | Core automated accessibility engine. |
| **adhan** (`npm:adhan`) | Batoul Apps | MIT License: *"Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the 'Software'), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software..."* | **YES** | **YES** | [github.com/batoulapps/adhan-js](https://github.com/batoulapps/adhan-js) (2026-11-21) | Dependency used for offline calculation of Islamic prayer times in mosque kiosk and personal devices. |

---

## 2. Risk Mitigation & Permission Inquiries

1. **Font Permission (`01_quranwbw_font_permission.md`):** Permission requested by Usman Bari on 2026-11-20, awaiting reply.
2. **QUL Script Data Permission (`02_tarteel_qul_commercial_permission.md`):** Submitted to Tarteel AI team.
3. **QuranEnc Terms Notice (`03_quranenc_commercial_clarification.md`):** Submitted to QuranEnc management.
4. **Recitation Audio Inquiry (`04_alafasy_recitation_permission.md`):** Drafted for Sheikh Mishary Rashid Alafasy / EveryAyah.
5. **Quran.com Tajweed & WBW Audio Permission (`05_qurancom_tajweed_permission.md`):** Drafted for Quran Foundation / Quran.com leadership.

## UI typeface — Plus Jakarta Sans
- Files: `fonts/jakarta/plus-jakarta-sans-{latin,latin-ext}-{400..800}-normal.woff2`
- Source: Tokotype, https://github.com/tokotype/PlusJakartaSans (packaged via npm `@fontsource/plus-jakarta-sans` 5.3.0)
- License: SIL Open Font License 1.1 (`fonts/jakarta/OFL.txt`) — free for commercial use, embedding allowed.

## Namaz recitations (data/namaz/recitations.json)
- Quran passages (Bismillah, Al-Fatihah, Al-Ikhlas, Ibrahim 14:40-41) are copied at build time from data/surahs by `scripts/build_namaz_recitations.py` (Tanzil Arabic; Junagarhi Urdu; Saheeh International English via QuranEnc). `tests/test_kiosk.py` checks they match exactly.
- Sunnah adhkar (Takbeer, Thana, Ta'awwudh, Ruku/Sajdah tasbeeh, Tasmee/Tahmeed, Jalsa, Tashahhud, Durood Ibrahimi, Salam) use the standard Hanafi wording with hadith references; Urdu/English meanings were prepared for Baseerah. Recorded as `reviewed_by: pending-scholar-review` until a scholar signs off.

## Added Nov 2026
- **qrcode-generator 1.4.4** (Kazuhiko Arase, MIT) vendored as `js/vendor/qrcode.esm.js` for "Continue on your phone" QR codes and the QR on shared ayah images. "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
- **Word statistics** (`data/word_freq.js`, `data/vocab.js`) are computed by `scripts/build_word_data.py` from the app's own word-by-word data; no new third-party text.
- **Notification chime** is synthesised with Web Audio in `js/core/notifications.js` (no audio file).

## Word timings (recitation highlight)
- **Data:** quran-align by Collin Fair, release 2016-11-24, `Alafasy_128kbps.json`
- **License:** Creative Commons Attribution 4.0 (CC BY 4.0) — commercial use allowed with attribution
- **Source:** https://github.com/cpfair/quran-align
- **Modified:** re-indexed to the app's word list and gaps filled (`scripts/build_word_timings.py`), stored in `data/timings/alafasy/`.
- **Used for:** highlighting the word being recited by Mishary Alafasy. Other reciters use an on-device estimate.

## Word roots and lemmas (root explorer, word-part colours)
- **Data:** Tarteel QUL "Word root" and "Word lemma" (qul.tarteel.ai/resources/morphology), downloaded 2026-11-27
- **License:** UNKNOWN — same status as QUL Morphology Resource 77; covered under the Tarteel commercial-permission inquiry (`02_tarteel_qul_commercial_permission.md`).
- **Modified:** converted to `data/morph/NNN.json` (word splits) and `data/roots.json` by `scripts/build_roots_morph.py`. Quran text is not changed.

## Mushaf page numbers (Page view)
- **Data:** page and juz of every ayah (standard 604-page Madani numbering), from `info.json` in fawazahmed0/quran-api
- **License:** The Unlicense (public domain), https://github.com/fawazahmed0/quran-api. Derived from Tanzil metadata.
- **Modified:** reduced to page starts + juz per page in `data/pages.json` by `scripts/build_pages.py`.

## Hadith (Sahih al-Bukhari, Sahih Muslim)
- **Data:** Arabic (with tashkeel), Urdu and English text of Sahih al-Bukhari and Sahih Muslim, editions `ara-*`, `urd-*`, `eng-*` from fawazahmed0/hadith-api (branch `1`), downloaded 2026-12-15
- **License (dataset):** The Unlicense (public domain), https://github.com/fawazahmed0/hadith-api
- **Translators:** English — Muhsin Khan (Bukhari), Abdul Hamid Siddiqui (Muslim). Urdu translator not named in the dataset. These translations are widely redistributed (e.g. sunnah.com); the translators' own commercial terms are **UNCONFIRMED**.
- **Modified:** text unchanged; split per chapter into `data/hadith/<book>/<chapter>.json`, short English hadith (≤230 characters) listed for the daily notification in `netlify/lib/hadith-en.mjs`, by `scripts/build_hadith.py`. 570 Bukhari hadith have no Urdu text in the source; the app says so instead of filling it in.

## Translation audio (Listen mode)
- **Urdu:** Shamshad Ali Khan, `everyayah.com/data/translations/urdu_shamshad_ali_khan_46kbps/`
- **English:** Sahih International, read by Ibrahim Walk, `everyayah.com/data/English/Sahih_Intnl_Ibrahim_Walk_192kbps/`
- **License:** UNKNOWN — same status as the other EveryAyah recitations above (streamed, not bundled).
