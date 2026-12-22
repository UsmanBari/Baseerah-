/* Baseerah — shared behaviour for every sheet and dialog.
 * All of them are appended to <body> as .bottom-sheet-overlay / .modal-overlay,
 * so one place can give them what people expect from a native app:
 *   - the phone's Back button closes the open sheet instead of leaving the page
 *   - a bottom sheet can be pulled down to close it
 *   - keyboard focus stays inside, and returns to where it was afterwards
 *   - the page behind does not scroll
 */
const SELECTOR = ".bottom-sheet-overlay, .modal-overlay";
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let started = false;
let ownBack = false;       // we called history.back() ourselves
const returnTo = new WeakMap();

const openOverlays = () => [...document.body.children].filter((el) => el.matches && el.matches(SELECTOR));
const marked = () => !!(history.state && history.state.baseerahSheet);

function closeOverlay(el) {
  const btn = el.querySelector(".btn-close");
  if (btn) btn.click();
  if (el.isConnected && !btn) el.remove();
}

/** Keep one history entry while anything is open. */
function sync() {
  const open = openOverlays().length > 0;
  document.body.classList.toggle("has-overlay", open);
  if (ownBack) return;
  if (open && !marked()) {
    history.pushState({ baseerahSheet: true }, "", location.href);
  } else if (!open && marked()) {
    // Closed with a button or a tap outside: take our entry away again. A short
    // wait lets a sheet that opens another sheet, or a page, do so first.
    setTimeout(() => {
      if (ownBack || !marked() || openOverlays().length) return;
      ownBack = true;
      history.back();
    }, 40);
  }
}

function onPopState() {
  if (ownBack) { ownBack = false; sync(); return; }
  const open = openOverlays();
  if (open.length && !marked()) {
    closeOverlay(open[open.length - 1]);
    sync();
  } else if (!open.length && marked()) {
    // Went back onto a leftover entry (a link inside a sheet opened a page): skip it.
    ownBack = true;
    history.back();
  }
}

function onKeydown(e) {
  if (e.key !== "Tab") return;
  const open = openOverlays();
  const top = open[open.length - 1];
  if (!top) return;
  const items = [...top.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (!top.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

/* ---------- pull down to close ---------- */
function scrollerOf(el, sheet) {
  for (let n = el; n && n !== sheet.parentElement; n = n.parentElement) {
    if (n.scrollHeight > n.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n;
  }
  return null;
}
let drag = null;
function onTouchStart(e) {
  drag = null;
  if (e.touches.length !== 1) return;
  const sheet = e.target.closest && e.target.closest(".bottom-sheet-overlay > .bottom-sheet");
  if (!sheet || e.target.closest("input, textarea, select, canvas, [data-no-pull]")) return;
  const sc = scrollerOf(e.target, sheet);
  if (sc && sc.scrollTop > 0) return;
  drag = { sheet, x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp, dy: 0, on: false };
}
function onTouchMove(e) {
  if (!drag) return;
  const dy = e.touches[0].clientY - drag.y, dx = Math.abs(e.touches[0].clientX - drag.x);
  if (!drag.on) {
    if (dy < -6 || dx > 12) { drag = null; return; }
    if (dy < 8) return;
    drag.on = true;
    drag.sheet.style.transition = "none";
  }
  if (e.cancelable) e.preventDefault();
  drag.dy = Math.max(0, dy - 8);
  drag.sheet.style.transform = `translateY(${drag.dy}px)`;
}
function onTouchEnd(e) {
  const d = drag;
  drag = null;
  if (!d || !d.on) return;
  const speed = d.dy / Math.max(1, e.timeStamp - d.t);
  d.sheet.style.transition = "transform 200ms cubic-bezier(.32,.72,0,1)";
  if (e.type === "touchend" && (d.dy > Math.min(140, d.sheet.offsetHeight * 0.3) || (speed > 0.6 && d.dy > 40))) {
    d.sheet.style.transform = "translateY(105%)";
    setTimeout(() => closeOverlay(d.sheet.parentElement), 170);
  } else {
    d.sheet.style.transform = "";
    setTimeout(() => { d.sheet.style.transition = ""; }, 220);
  }
}

export function initOverlays() {
  if (started) return;
  started = true;
  let lastFocus = null;
  document.addEventListener("focusin", (e) => { if (!e.target.closest(SELECTOR)) lastFocus = e.target; });
  new MutationObserver((list) => {
    let touched = false;
    for (const m of list) {
      for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches(SELECTOR)) { touched = true; returnTo.set(n, lastFocus); }
      for (const n of m.removedNodes) if (n.nodeType === 1 && n.matches(SELECTOR)) {
        touched = true;
        const back = returnTo.get(n);
        if (back && back.isConnected && document.activeElement === document.body) back.focus({ preventScroll: true });
      }
    }
    if (touched) sync();
  }).observe(document.body, { childList: true });
  window.addEventListener("popstate", onPopState);
  document.addEventListener("keydown", onKeydown);
  document.addEventListener("touchstart", onTouchStart, { passive: true });
  document.addEventListener("touchmove", onTouchMove, { passive: false });
  document.addEventListener("touchend", onTouchEnd);
  document.addEventListener("touchcancel", onTouchEnd);
}
