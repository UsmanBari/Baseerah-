/* Baseerah — Listen mode screen (#listen/<surah>/<ayah>), phone app only.
 * Arabic recitation, then the recorded Urdu or English translation, ayah after
 * ayah. Shows the app's own Arabic and translation text for the ayah playing. */
import { ayahText } from "../core/ayah-text.js";
import { state } from "../core/state.js";
import { t } from "../core/i18n.js";
import { router } from "../core/router.js";
import { Icons } from "../ui/icons.js";
import { listenPlayer, listenPrefs, saveListenPrefs } from "../core/listen.js";
import { loadSurahData } from "./quran-views.js";

const L = (k) => t(k, state.lang);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
let unsub = null;
let routeWatch = null;

export function renderListenScreen(container, params = []) {
  if (unsub) { unsub(); unsub = null; }
  const prefs = listenPrefs();
  const s = clamp(parseInt(params[0], 10), 1, 114, prefs.surah);
  const total = (window.BASEERAH_INDEX && window.BASEERAH_INDEX[s - 1] || {}).ayahCount || 7;
  const a = clamp(parseInt(params[1], 10), 1, total, s === prefs.surah ? Math.min(prefs.ayah, total) : 1);
  const index = window.BASEERAH_INDEX || [];

  container.innerHTML = `
    <div class="screen active screen-listen" dir="ltr">
      <header class="settings-page-header">
        <button type="button" class="btn-header-back settings-back" data-back aria-label="${L("back")}">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
          <span>${L("back")}</span>
        </button>
        <h1 class="settings-page-title">${L("listenTitle")}</h1>
      </header>
      <main class="ls-main">
        <section class="ls-stage" aria-live="polite">
          <div class="ls-surah">
            <select class="ls-surah-select" aria-label="${L("surahs")}">
              ${index.map((x) => `<option value="${x.number}" ${x.number === s ? "selected" : ""}>${x.number}. ${esc(x.nameEn)} · ${esc(x.nameAr)}</option>`).join("")}
            </select>
          </div>
          <div class="ls-now">
            <span class="ls-ref"></span>
            <span class="ls-part"></span>
          </div>
          <p class="ls-ar" lang="ar" dir="rtl"></p>
          <p class="ls-tr"></p>
          <div class="ls-progress" aria-hidden="true"><span></span></div>
        </section>

        <div class="ls-controls">
          <button type="button" class="ls-btn" data-act="prev" aria-label="${L("listenPrev")}">${Icons.skipBack(24)}</button>
          <button type="button" class="ls-btn ls-play" data-act="toggle" aria-label="${L("listenPlay")}">${Icons.play(34)}</button>
          <button type="button" class="ls-btn" data-act="next" aria-label="${L("listenNext")}">${Icons.skipFwd(24)}</button>
        </div>

        <section class="ls-options">
          <div class="ls-opt">
            <span class="ls-opt-label">${L("listenAfterArabic")}</span>
            <div class="ls-seg" role="group" aria-label="${L("listenAfterArabic")}">
              ${["ur", "en", "off"].map((k) => `<button type="button" data-tr="${k}" aria-pressed="${prefs.tr === k}">${L("listenTr_" + k)}</button>`).join("")}
            </div>
          </div>
          <div class="ls-opt">
            <span class="ls-opt-label">${L("listenSleep")}</span>
            <div class="ls-seg" role="group" aria-label="${L("listenSleep")}">
              ${[0, 15, 30, 60].map((m) => `<button type="button" data-sleep="${m}" aria-pressed="false">${m ? `${m} min` : L("listenSleepOff")}</button>`).join("")}
            </div>
          </div>
          <label class="ls-check">
            <input type="checkbox" class="ls-continuous" ${prefs.continuous ? "checked" : ""}>
            <span>${L("listenContinuous")}</span>
          </label>
          <p class="ls-note">${L("listenNote")}</p>
        </section>
      </main>
    </div>`;

  container.querySelector("[data-back]").addEventListener("click", () => {
    if (history.length > 1) history.back(); else router.navigate("home");
  });

  const stage = container.querySelector(".ls-stage");
  const refEl = stage.querySelector(".ls-ref");
  const partEl = stage.querySelector(".ls-part");
  const arEl = stage.querySelector(".ls-ar");
  const trEl = stage.querySelector(".ls-tr");
  const bar = stage.querySelector(".ls-progress span");
  const playBtn = container.querySelector(".ls-play");
  const select = container.querySelector(".ls-surah-select");
  let shownKey = "";

  // Before anything plays, show the ayah we will start from.
  listenPlayer.surah = listenPlayer.playing ? listenPlayer.surah : s;
  listenPlayer.ayah = listenPlayer.playing ? listenPlayer.ayah : a;

  const draw = async (st) => {
    playBtn.innerHTML = st.playing ? Icons.pause(34) : Icons.play(34);
    playBtn.setAttribute("aria-label", L(st.playing ? "listenPause" : "listenPlay"));
    const info = (window.BASEERAH_INDEX || [])[st.surah - 1] || {};
    refEl.textContent = `${info.nameEn || ""} ${st.surah}:${st.ayah}`;
    partEl.textContent = !st.playing ? "" : st.part === "tr" ? L(listenPrefs().tr === "ur" ? "listenPartUr" : "listenPartEn") : L("listenPartAr");
    partEl.className = `ls-part is-${st.part}`;
    bar.style.width = `${Math.round((st.ayah / (st.total || 1)) * 100)}%`;
    if (String(select.value) !== String(st.surah)) select.value = String(st.surah);
    container.querySelectorAll("[data-sleep]").forEach((b) => {
      const m = Number(b.getAttribute("data-sleep"));
      b.setAttribute("aria-pressed", String(m === (st.sleepMinutes || 0)));
    });
    stage.classList.toggle("is-tr", st.part === "tr");
    const key = `${st.surah}:${st.ayah}`;
    if (key === shownKey) return;
    shownKey = key;
    try {
      const data = await loadSurahData(st.surah);
      if (shownKey !== key) return;
      const ay = data.ayahs.find((x) => x.number === st.ayah);
      if (!ay) return;
      arEl.textContent = ayahText(ay);
      const tr = listenPrefs().tr;
      const text = (tr === "en" ? ay.en : ay.ur || ay.en) || "";
      trEl.textContent = tr === "off" ? "" : text.replace(/\[\d+\]/g, "").trim();
      trEl.setAttribute("lang", tr === "en" ? "en" : "ur");
      trEl.setAttribute("dir", tr === "en" ? "ltr" : "rtl");
    } catch (_) {
      arEl.textContent = "";
      trEl.textContent = L("hadithOffline");
    }
  };
  unsub = listenPlayer.subscribe(draw);
  draw(listenPlayer.snapshot());

  container.querySelector(".ls-controls").addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.getAttribute("data-act");
    if (act === "toggle") {
      if (!listenPlayer.audio || !listenPlayer.audio.src) listenPlayer.start(listenPlayer.surah, listenPlayer.ayah);
      else listenPlayer.toggle();
    } else if (act === "next") listenPlayer.next();
    else if (act === "prev") listenPlayer.prev();
  });
  select.addEventListener("change", () => {
    const ns = Number(select.value);
    history.replaceState(null, "", `#listen/${ns}/1`);
    if (listenPlayer.playing) listenPlayer.start(ns, 1);
    else { listenPlayer.surah = ns; listenPlayer.ayah = 1; listenPlayer.emit(); }
  });
  container.querySelectorAll("[data-tr]").forEach((b) => b.addEventListener("click", () => {
    saveListenPrefs({ tr: b.getAttribute("data-tr") });
    container.querySelectorAll("[data-tr]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    shownKey = "";
    draw(listenPlayer.snapshot());
  }));
  container.querySelectorAll("[data-sleep]").forEach((b) => b.addEventListener("click", () => {
    const m = Number(b.getAttribute("data-sleep"));
    listenPlayer.setSleep(m);
  }));
  container.querySelector(".ls-continuous").addEventListener("change", (e) => saveListenPrefs({ continuous: e.target.checked }));

  // Leaving the screen inside the app stops listen mode (the lock screen keeps it going).
  if (routeWatch) window.removeEventListener("hashchange", routeWatch);
  routeWatch = () => {
    if (!location.hash.startsWith("#listen")) {
      listenPlayer.stop();
      if (unsub) { unsub(); unsub = null; }
      window.removeEventListener("hashchange", routeWatch);
      routeWatch = null;
    }
  };
  window.addEventListener("hashchange", routeWatch);
}

function clamp(n, lo, hi, dflt) {
  return Number.isInteger(n) && n >= lo && n <= hi ? n : dflt;
}
