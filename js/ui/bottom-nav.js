/* Baseerah — the bar at the bottom of the phone app: the main sections, one tap
 * away. Hidden while reading, listening or counting, and never on the kiosk. */
import { state } from "../core/state.js";
import { t } from "../core/i18n.js";
import { router } from "../core/router.js";
import { Icons } from "./icons.js";

const TABS = [
  { id: "home", route: "home", icon: Icons.homeIcon, label: "home" },
  { id: "quran", route: "surahs", icon: Icons.book, label: "navQuran" },
  { id: "search", route: "search", icon: Icons.search, label: "search" },
  { id: "hadith", route: "hadith", icon: Icons.scroll, label: "hadithTitle" },
  { id: "namaz", route: "namaz", icon: Icons.mosque, label: "navNamaz" }
];
/** Which tab each screen belongs to. Screens that are not listed have no bar. */
const TAB_OF = { home: "home", surahs: "quran", juz: "quran", search: "search", hadith: "hadith", namaz: "namaz", saved: "home", plan: "home", khatam: "home" };

let nav = null;

function build() {
  nav = document.createElement("nav");
  nav.className = "bottom-nav";
  nav.setAttribute("aria-label", t("navLabel", state.lang));
  nav.innerHTML = TABS.map((x) => `
    <button type="button" class="bn-item" data-tab="${x.id}">
      <span class="bn-icon">${x.icon(23)}</span><span class="bn-label">${t(x.label, state.lang)}</span>
    </button>`).join("");
  nav.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (!b) return;
    const tab = TABS.find((x) => x.id === b.getAttribute("data-tab"));
    const here = location.hash.replace(/^#\/?/, "") || "home";
    // Tapping the section you are already on takes you back to its top.
    if (here === tab.route) window.scrollTo({ top: 0, behavior: "smooth" });
    else router.navigate(tab.route);
  });
  document.body.appendChild(nav);
}

function update() {
  const screen = (location.hash.replace(/^#\/?/, "") || "home").split("/")[0];
  const tab = state.isKiosk ? null : TAB_OF[screen];
  if (tab && !nav) build();
  document.body.classList.toggle("has-bottom-nav", !!tab);
  if (!nav) return;
  nav.hidden = !tab;
  nav.querySelectorAll("[data-tab]").forEach((b) => {
    const on = b.getAttribute("data-tab") === tab;
    b.classList.toggle("active", on);
    if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
}

export function initBottomNav() {
  update();
  window.addEventListener("hashchange", update);
  state.subscribe(update);
}
