/* Baseerah — Commercial Mosque Kiosk Entry Point (ES Module) */
import { router } from "./core/router.js";
import { state } from "./core/state.js";
import { audioManager } from "./core/audio.js";
import { UIComponents } from "./ui/components.js";
import { Storage } from "./core/storage.js";
import { t } from "./core/i18n.js";
import { Idle } from "./core/idle.js";
import { renderHomeScreen } from "./screens/home.js";
import { renderSurahListScreen } from "./screens/surah-list.js";
import { renderQuranScreen } from "./screens/quran.js";
import { renderNamazScreen } from "./screens/namaz.js";
import { renderAboutScreen } from "./screens/about.js";
import { renderSettingsScreen } from "./screens/settings.js";
import { renderLearnScreen } from "./screens/learn.js";
import { renderPlanScreen } from "./screens/plan.js";
import { renderQiblaScreen } from "./screens/qibla.js";
import { renderTasbeehScreen } from "./screens/tasbeeh.js";
import { renderHadithScreen } from "./screens/hadith.js";
import { renderListenScreen } from "./screens/listen.js";
import { renderSearchScreen } from "./screens/search.js";
import { renderSavedScreen } from "./screens/saved.js";
import { renderKhatamScreen } from "./screens/khatam.js";
import { initBottomNav } from "./ui/bottom-nav.js";
import { initOverlays } from "./ui/overlays.js";
import { renderAdminScreen } from "./screens/admin.js";
import { renderAttractScreen } from "./screens/attract.js";
import { renderNotFoundScreen } from "./screens/notfound.js";
import { NotificationManager } from "./core/notifications.js";

// Global Error Boundary (Graceful bilingual fallback with Reload)
let errorBoundaryActive = false;
function handleGlobalError(error) {
  console.error("Baseerah global error caught:", error);
  if (errorBoundaryActive) return;
  const appEl = document.getElementById("app-container");
  if (!appEl) return;
  // If app is blank or crashed during navigation
  if (!appEl.children.length || appEl.querySelector(".screen") === null) {
    errorBoundaryActive = true;
    const isUr = !state || state.lang === "ur";
    const lang = isUr ? "ur" : "en";
    appEl.innerHTML = `
      <div class="baseerah-error-boundary" role="alert" dir="${isUr ? "rtl" : "ltr"}">
        <div class="error-boundary-card">
          <div class="error-icon" aria-hidden="true">⚠️</div>
          <h2 class="error-title">${t("somethingWentWrong", lang)}</h2>
          <p class="error-desc">${t("somethingWentWrong", lang)}</p>
          <button type="button" class="btn btn-primary btn-reload" onclick="window.location.reload()">
            ${t("reloadApp", lang)}
          </button>
        </div>
      </div>
    `;
  }
}
window.addEventListener("error", (e) => handleGlobalError(e.error || e.message));
window.addEventListener("unhandledrejection", (e) => handleGlobalError(e.reason));

// Register Service Worker for PWA & 100% Offline Kiosk Operation
if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
  let hadController = !!navigator.serviceWorker.controller;
  let refreshing = false;
  /* A new version is in place. Reloading at once could throw away a note or a
   * recording, so it happens at a moment nobody notices: when the next screen
   * opens or the app goes to the background. A small button does it right away. */
  let updateReady = false;
  const busy = () => document.body.classList.contains("has-overlay")
    || audioManager.isPlayingAyah || audioManager.isPlayingBismillah || location.hash.startsWith("#listen")
    || (document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName));
  const applyUpdate = () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  };
  window.addEventListener("hashchange", () => { if (updateReady && !busy()) applyUpdate(); });
  document.addEventListener("visibilitychange", () => { if (updateReady && document.hidden && !busy()) applyUpdate(); });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    updateReady = true;
    // Just opened and not touched yet: switch straight away.
    const active = navigator.userActivation && navigator.userActivation.hasBeenActive;
    if (!active && !busy()) { applyUpdate(); return; }
    if (!state.isKiosk) UIComponents.showToast(t("updateReady", state.lang), { duration: 12000, action: t("updateNow", state.lang), onAction: applyUpdate });
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").then(
      (reg) => {
        console.info("Baseerah PWA ServiceWorker registered with scope:", reg && reg.scope);
      },
      (err) => {
        console.warn("ServiceWorker registration failed:", err);
      }
    );
  });
}

// Register Screen Handlers
// Mosque kiosk: Quran + Namaz only. Personal tools stay in the phone app.
const phoneOnly = (render) => (container, params) => (state.isKiosk ? router.navigate("home") : render(container, params));
router.register("home", renderHomeScreen);
router.register("surahs", renderSurahListScreen);
router.register("juz", (container, params) => renderSurahListScreen(container, ["juz", ...params]));
router.register("quran", renderQuranScreen);
router.register("namaz", renderNamazScreen);
router.register("about", renderAboutScreen);
router.register("settings", renderSettingsScreen);
router.register("learn", phoneOnly(renderLearnScreen));
router.register("plan", phoneOnly(renderPlanScreen));
router.register("qibla", phoneOnly(renderQiblaScreen));
router.register("tasbeeh", phoneOnly(renderTasbeehScreen));
router.register("hadith", renderHadithScreen); // Quran, Namaz and Hadith: on the kiosk too
router.register("listen", phoneOnly(renderListenScreen));
router.register("khatam", phoneOnly(renderKhatamScreen));
router.register("saved", phoneOnly(renderSavedScreen));
router.register("search", renderSearchScreen); // on the kiosk too
// Opened by the daily "Quran time" notification: jump to where the person left off.
router.register("continue", () => {
  let target = "quran/1/1";
  try {
    const lr = Storage.getLastRead();
    if (lr && lr.surah) target = `quran/${lr.surah}/${lr.ayah || 1}`;
  } catch (e) { /* first time: start at Al-Fatihah */ }
  history.replaceState(null, "", `#${target}`);
  router.resolveRoute();
});
// Headphones button in the Quran reader: listen mode from the ayah being read.
document.addEventListener("click", (e) => {
  const btn = e.target.closest && e.target.closest("[data-listen]");
  if (!btn || state.isKiosk) return;
  const s = parseInt(btn.getAttribute("data-listen"), 10) || 1;
  let a = 1;
  try {
    const lr = Storage.getLastRead();
    if (lr && lr.surah === s && lr.ayah) a = lr.ayah;
  } catch (_) { /* start of surah */ }
  router.navigate(`listen/${s}/${a}`);
});
router.register("admin", renderAdminScreen);
router.register("attract", renderAttractScreen);
router.register("notfound", renderNotFoundScreen);

// Offline Status Indicator
function initOfflineIndicator() {
  const banner = document.createElement("aside");
  banner.id = "offline-indicator";
  banner.className = "offline-banner";
  banner.setAttribute("role", "status");
  banner.setAttribute("aria-live", "polite");
  
  const updateOfflineState = () => {
    const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
    document.body.classList.toggle("is-offline", isOffline);
    banner.hidden = !isOffline;
    banner.textContent = t("offlineBannerNotice", state.lang);
  };

  updateOfflineState();
  document.body.prepend(banner);

  window.addEventListener("offline", () => {
    updateOfflineState();
  });

  window.addEventListener("online", () => {
    updateOfflineState();
    if (window.UIComponents && window.UIComponents.showToast) {
      window.UIComponents.showToast(t("onlineRestored", state.lang));
    }
  });

  state.subscribe(() => {
    if (document.body.classList.contains("is-offline")) {
      updateOfflineState();
    }
  });
}
initOfflineIndicator();

// Expose state and router for tests
if (typeof window !== "undefined") {
  window.baseerahState = state;
  window.baseerahRouter = router;
  window.baseerahNotificationManager = NotificationManager;
}

// Apply stored kiosk preferences
function applyPreferences() {
  document.body.classList.toggle("high-contrast", !!state.highContrast);
  state.applyFontScale();
  state.applyTheme();
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === "ur" ? "rtl" : "ltr";
}

state.subscribe(() => {
  applyPreferences();
});

// Kiosk Lockdown Controls
document.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("gesturestart", (e) => e.preventDefault());

// Initialize Idle Timer
Idle.init();

// Initialize Notification Engine
NotificationManager.init();

// Boot application
applyPreferences();
initOverlays();
initBottomNav();
router.resolveRoute();
