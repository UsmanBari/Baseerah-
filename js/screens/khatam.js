/* Baseerah — Group Khatam (phone app): finish the Quran together.
 * Routes: #khatam (my khatams), #khatam/CODE (one khatam; also the share link). */
import { state } from "../core/state.js";
import { t, ur } from "../core/i18n.js";
import { router } from "../core/router.js";
import { Storage } from "../core/storage.js";
import { GroupKhatam } from "../core/group-khatam.js";
import { Icons } from "../ui/icons.js";
import { UIComponents } from "../ui/components.js";
import { sheetShell, qrSvg } from "../ui/share.js";

const L = (k, v = {}) => Object.entries(v).reduce((s, [a, b]) => s.split(`{${a}}`).join(b), t(k, state.lang));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const REFRESH_MS = 25000;
const ERRORS = { offline: "khOffline", taken: "khTaken", changed: "khChanged", not_yours: "khNotYours", slow_down: "khSlow", not_found: "khNotFound" };
const errorText = (e) => L(ERRORS[e && e.code] || "khError");
const toast = (msg) => UIComponents.showToast(msg);
const buzz = () => { try { if (navigator.vibrate) navigator.vibrate(20); } catch (_) { /* not supported */ } };

const dateLabel = (d) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
const dateIn = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

const header = (title, back, extra = "") => `
  <header class="settings-page-header kh-header">
    <button type="button" class="btn-header-back settings-back" data-back="${back}" aria-label="${L("back")}">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
      <span>${L("back")}</span>
    </button>
    <h1 class="settings-page-title">${title}</h1>${extra}
  </header>`;

/** 30-part ring: one segment per juz, so the picture and the list agree. */
function ring(k, size = 132) {
  const c = 60, r = 50, gap = 3.2, step = 360 / 30;
  const at = (deg) => { const a = (deg - 90) * Math.PI / 180; return `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`; };
  const s = GroupKhatam.stats(k);
  return `<svg class="kh-ring" viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="${L("khDoneOf", { n: s.done })}">
    ${k.juz.map((j, i) => `<path d="M${at(i * step + gap / 2)}A${r} ${r} 0 0 1 ${at((i + 1) * step - gap / 2)}" class="${j ? (j.done ? "is-done" : "is-taken") : ""}"/>`).join("")}
    <text x="60" y="63" class="kh-ring-n">${s.done}</text><text x="60" y="80" class="kh-ring-of">${L("khOf30")}</text></svg>`;
}

export function renderKhatamScreen(container, params = []) {
  const code = GroupKhatam.parseCode(params[0]);
  if (code) return renderOne(container, code);
  renderList(container, !!params[0]);
}

/* ---------- my khatams ---------- */
function renderList(container, badCode) {
  const list = GroupKhatam.list();
  const step = (n, title, sub) => `<li><b>${n}</b><span><strong>${L(title)}</strong><small>${L(sub)}</small></span></li>`;
  container.innerHTML = `
    <div class="screen active screen-khatam" dir="ltr">
      ${header(`${L("khTitle")} <span class="bi-ur" lang="ur" dir="rtl">${ur("khTitle")}</span>`, "home")}
      <main class="kh-main">
        ${list.length ? `<div class="kh-list">${list.map((k) => {
          const s = GroupKhatam.stats(k);
          const sub = s.finished ? L("khFinished") : s.next ? L("khYourJuz", { n: s.next.juz }) : L("khFree", { n: s.free });
          return `<button type="button" class="kh-card" data-code="${k.code}">${ring(k, 76)}
            <span class="kh-card-text"><strong dir="auto">${esc(k.title)}</strong><small>${sub}</small>${k.target && !s.finished ? `<small>${L("khBy", { date: dateLabel(k.target) })}</small>` : ""}</span>${Icons.arrowRight(18)}</button>`;
        }).join("")}</div>` : `
        <section class="kh-intro">
          <h2>${L("khIntroTitle")}</h2><p>${L("khIntroSub")}</p>
          <ol class="kh-steps">${step(1, "khStep1", "khStep1Sub")}${step(2, "khStep2", "khStep2Sub")}${step(3, "khStep3", "khStep3Sub")}</ol>
        </section>`}
        <button type="button" class="kh-primary" id="kh-create">${L("khCreate")}</button>
        <form class="kh-join" autocomplete="off">
          <label for="kh-code">${L("khHaveCode")}</label>
          <div><input id="kh-code" type="text" inputmode="text" autocapitalize="characters" spellcheck="false" placeholder="ABCD2345" aria-describedby="kh-join-msg"><button type="submit">${L("khOpen")}</button></div>
          <p id="kh-join-msg" role="status">${badCode ? L("khBadCode") : ""}</p>
        </form>
      </main>
    </div>`;
  container.querySelector("[data-back]").addEventListener("click", () => router.navigate("home"));
  container.querySelectorAll("[data-code]").forEach((b) => b.addEventListener("click", () => router.navigate(`khatam/${b.dataset.code}`)));
  container.querySelector("#kh-create").addEventListener("click", openCreate);
  container.querySelector(".kh-join").addEventListener("submit", (e) => {
    e.preventDefault();
    const c = GroupKhatam.parseCode(container.querySelector("#kh-code").value);
    if (c) router.navigate(`khatam/${c}`);
    else container.querySelector("#kh-join-msg").textContent = L("khBadCode");
  });
}

const dayChoices = () => `
  <fieldset class="kh-days"><legend>${L("khFinishBy")}</legend>
    ${[[0, L("khNoDate")], [7, L("khDays", { n: 7 })], [15, L("khDays", { n: 15 })], [30, L("khDays", { n: 30 })]].map(([d, label]) => `<label><input type="radio" name="kh-days" value="${d}" ${d === 0 ? "checked" : ""}><span>${label}</span></label>`).join("")}
  </fieldset>`;
const chosenDate = (form) => { const d = Number(form.querySelector("[name=kh-days]:checked").value); return d ? dateIn(d) : null; };

/** Runs one action from a form or button: no double taps, errors shown in place. */
async function attempt(btn, status, fn) {
  if (btn.disabled) return;
  btn.disabled = true;
  if (status) status.textContent = "";
  try { await fn(); } catch (e) {
    if (status && status.isConnected) status.textContent = errorText(e); else toast(errorText(e));
  }
  btn.disabled = false;
}

function openCreate() {
  const { sheet, close } = sheetShell(L("khCreate"), `
    <form class="kh-form" autocomplete="off">
      <label for="kh-title">${L("khName")}</label>
      <input id="kh-title" type="text" maxlength="50" dir="auto" placeholder="${esc(L("khNamePh"))}" required>
      <label for="kh-by">${L("khYourName")}</label>
      <input id="kh-by" type="text" maxlength="24" dir="auto" value="${esc(GroupKhatam.name())}" required>
      ${dayChoices()}
      <p class="kh-error" role="alert"></p>
      <button type="submit" class="kh-primary">${L("khCreateDo")}</button>
      <p class="settings-help-text">${L("khPrivacy")}</p>
    </form>`);
  const form = sheet.querySelector("form");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = form.querySelector("#kh-title").value.trim(), name = form.querySelector("#kh-by").value.trim();
    if (!title || !name) { form.querySelector(".kh-error").textContent = L("khNeedNames"); return; }
    attempt(form.querySelector(".kh-primary"), form.querySelector(".kh-error"), async () => {
      const k = await GroupKhatam.call("create", { title, name, target: chosenDate(form) });
      GroupKhatam.setName(name);
      close();
      justMade = k.code;
      router.navigate(`khatam/${k.code}`);
    });
  });
  form.querySelector("#kh-title").focus({ preventScroll: true });
}

function openShare(k, title = L("khInvite")) {
  const s = GroupKhatam.stats(k);
  const url = GroupKhatam.url(k.code);
  const text = s.finished ? L("khShareDone", { title: k.title }) : L("khShareText", { title: k.title, n: s.free });
  const { sheet, close } = sheetShell(title, `
    <div class="kh-share">
      <div class="qr-box">${qrSvg(url, 180)}</div>
      <p class="kh-code-line">${L("khCode")} <strong>${k.code}</strong></p>
      <a class="kh-primary kh-wa" href="https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}" target="_blank" rel="noopener">${L("khWhatsapp")}</a>
      <div class="kh-two"><button type="button" data-do="copy">${Icons.copy(18)} ${L("khCopy")}</button>${navigator.share ? `<button type="button" data-do="share">${Icons.share(18)} ${L("khMore")}</button>` : ""}</div>
    </div>`);
  sheet.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-do]");
    if (!b) return;
    if (b.dataset.do === "share") { try { await navigator.share({ title: k.title, text, url }); close(); } catch (_) { /* closed */ } return; }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); toast(L("khCopied")); } catch (_) { toast(url); }
  });
}

/* ---------- one khatam ---------- */
let justMade = "";
let live = null; // { timer, stop }

function renderOne(container, code) {
  if (live) live.stop();
  let k = GroupKhatam.get(code);
  let note = "";
  let shownAt = Date.now();
  const mine = () => container.querySelector(`.screen-khatam[data-code="${code}"]`);

  function draw() {
    if (k) {
      const old = mine();
      const y = old ? window.scrollY : 0;
      const focused = old && old.contains(document.activeElement) ? document.activeElement.dataset.juz : null;
      container.innerHTML = oneHtml(k, note);
      wire();
      if (old) window.scrollTo(0, y);
      const again = focused && container.querySelector(`[data-juz="${focused}"]`);
      if (again) again.focus({ preventScroll: true });
    } else {
      container.innerHTML = `<div class="screen active screen-khatam" data-code="${code}" dir="ltr">${header(L("khTitle"), "khatam")}
        <main class="kh-main">${note ? `<div class="sr-empty">${Icons.users(40)}<p>${note}</p></div><button type="button" class="kh-primary" data-retry>${L("khRetry")}</button>`
          : `<div class="sr-skel" role="status" aria-label="${L("loading")}"><span></span><span></span><span></span></div>`}</main></div>`;
      wire();
    }
  }

  async function refresh() {
    try {
      const fresh = await GroupKhatam.call("view", { code });
      const changed = !k || note || fresh.updated !== k.updated || !mine();
      k = fresh; note = "";
      if (mine() && changed) draw();
    } catch (e) {
      if (!mine()) return;
      if (e.code === "not_found") { GroupKhatam.forget(code); k = null; note = L("khNotFound"); draw(); stop(); return; }
      const text = k ? L("khOfflineCopy") : errorText(e);
      if (text !== note) { note = text; draw(); }
    }
  }

  async function act(op, data, btn, status, after) {
    await attempt(btn, status, async () => {
      try { k = await GroupKhatam.call(op, { code, ...data }); note = ""; } catch (e) {
        if (e.khatam) { k = e.khatam; if (mine()) draw(); }
        throw e;
      }
      if (mine()) draw();
      if (after) after();
    });
  }

  function wire() {
    container.querySelector("[data-back]").addEventListener("click", () => router.navigate("khatam"));
    container.querySelector(".screen-khatam").addEventListener("click", (e) => {
      const el = e.target.closest("[data-juz], [data-share], [data-read], [data-retry], [data-restart], [data-remove], [data-leave], [data-pick]");
      if (!el) return;
      if (el.dataset.juz) openJuz(Number(el.dataset.juz));
      else if (el.hasAttribute("data-share")) openShare(k);
      else if (el.dataset.read) readJuz(Number(el.dataset.read));
      else if (el.hasAttribute("data-retry")) { note = ""; draw(); refresh(); }
      else if (el.hasAttribute("data-pick")) { const f = container.querySelector(".kh-juz:not(.is-taken):not(.is-done)"); if (f) openJuz(Number(f.dataset.juz)); }
      else if (el.hasAttribute("data-restart")) openRestart();
      else confirmRemove(el.hasAttribute("data-remove"));
    });
  }

  const readJuz = (n) => {
    const at = GroupKhatam.start(n, Storage.getLastRead());
    if (at) router.navigate(`quran/${at.surah}/${at.ayah}`);
  };

  function openJuz(n) {
    const j = k.juz[n - 1];
    const m = ((window.BASEERAH_METADATA || {}).juzs || [])[n - 1];
    const nameOf = (s) => ((window.BASEERAH_INDEX || [])[s - 1] || {}).nameEn || "";
    const range = m ? `${nameOf(m.start.surah)} ${m.start.surah}:${m.start.ayah} – ${nameOf(m.end.surah)} ${m.end.surah}:${m.end.ayah}` : "";
    const can = j && (j.mine || k.owner);
    const head = `<p class="kh-range">${esc(range)}</p>`;
    let body;
    if (!j) body = `
      <form class="kh-form" autocomplete="off">
        <label for="kh-who">${L("khWho")}</label>
        <input id="kh-who" type="text" maxlength="24" dir="auto" value="${esc(GroupKhatam.name())}" required>
        <p class="settings-help-text">${L("khWhoSub")}</p>
        <p class="kh-error" role="alert"></p>
        <button type="submit" class="kh-primary">${L("khTake", { n })}</button>
      </form>`;
    else body = `
      <p class="kh-who"><span dir="auto">${esc(j.n)}</span> <b class="${j.done ? "ok" : ""}">${L(j.done ? "khRead" : "khReading")}</b></p>
      <p class="kh-error" role="alert"></p>
      ${j.mine && !j.done ? `<button type="button" class="kh-secondary" data-do="open">${Icons.book(18)} ${L("khReadJuz", { n })}</button>` : ""}
      ${can ? `<button type="button" class="${j.done ? "kh-secondary" : "kh-primary"}" data-do="done">${L(j.done ? "khNotDone" : "khMarkDone")}</button>` : `<p class="settings-help-text">${L("khSomeoneElse")}</p>`}
      ${can && !j.done ? `<button type="button" class="kh-quiet" data-do="release">${L(j.mine ? "khGiveBack" : "khFreeIt")}</button>` : ""}`;
    const { sheet, close } = sheetShell(L("khJuz", { n }), head + body);
    const status = sheet.querySelector(".kh-error");
    const form = sheet.querySelector("form");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const name = form.querySelector("input").value.trim();
        if (!name) { status.textContent = L("khNeedName"); return; }
        act("claim", { juz: n, name }, form.querySelector("button"), status, () => {
          if (!GroupKhatam.name()) GroupKhatam.setName(name);
          buzz(); close(); toast(L("khTakenBy", { n, name }));
        });
      });
      if (!GroupKhatam.name()) form.querySelector("input").focus({ preventScroll: true });
      return;
    }
    sheet.addEventListener("click", (e) => {
      const b = e.target.closest("[data-do]");
      if (!b) return;
      if (b.dataset.do === "open") { close(); readJuz(n); return; }
      const release = b.dataset.do === "release";
      act(release ? "release" : "done", release ? { juz: n } : { juz: n, done: !j.done }, b, status, () => {
        buzz(); close();
        if (!release && !j.done) toast(GroupKhatam.stats(k).finished ? L("khAllDone") : L("khJuzDone", { n }));
      });
    });
  }

  function openRestart() {
    const { sheet, close } = sheetShell(L("khRestart"), `<form class="kh-form"><p class="settings-help-text">${L("khRestartSub")}</p>${dayChoices()}<p class="kh-error" role="alert"></p><button type="submit" class="kh-primary">${L("khRestartDo", { n: k.round + 1 })}</button></form>`);
    const f = sheet.querySelector("form");
    f.addEventListener("submit", (e) => { e.preventDefault(); act("restart", { target: chosenDate(f) }, f.querySelector("button"), f.querySelector(".kh-error"), close); });
  }

  function confirmRemove(forAll) {
    const { sheet, close } = sheetShell(L(forAll ? "khDelete" : "khLeave"), `<p class="kh-range">${L(forAll ? "khDeleteSub" : "khLeaveSub")}</p><p class="kh-error" role="alert"></p>
      <button type="button" class="kh-primary kh-danger" data-yes>${L(forAll ? "khDeleteYes" : "khLeaveYes")}</button><button type="button" class="kh-quiet" data-no>${L("khKeep")}</button>`);
    sheet.querySelector("[data-no]").addEventListener("click", close);
    sheet.querySelector("[data-yes]").addEventListener("click", (e) => attempt(e.currentTarget, sheet.querySelector(".kh-error"), async () => {
      if (forAll) await GroupKhatam.call("remove", { code });
      stop(); GroupKhatam.forget(code); close(); router.navigate("khatam");
    }));
  }

  // Keep the list fresh while it is on screen, and stop when nobody is looking.
  function tick() {
    if (!mine()) { stop(); return; }
    if (document.visibilityState !== "visible" || Date.now() - shownAt > 15 * 60000 || document.querySelector(".bottom-sheet-overlay")) return;
    refresh();
  }
  const onVisible = () => { if (document.visibilityState === "visible" && mine()) { shownAt = Date.now(); refresh(); } };
  function stop() {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
    if (live && live.stop === stop) live = null;
  }
  const timer = setInterval(tick, REFRESH_MS);
  document.addEventListener("visibilitychange", onVisible);
  live = { stop };
  draw();
  if (justMade === code && k) { justMade = ""; openShare(k, L("khCreated")); } // inviting is always the next step
  refresh();
}

function oneHtml(k, note) {
  const s = GroupKhatam.stats(k);
  const people = new Map();
  k.juz.forEach((j, i) => { if (j) { if (!people.has(j.n)) people.set(j.n, []); people.get(j.n).push({ juz: i + 1, done: j.done }); } });
  const main = s.finished ? (k.owner ? `<button type="button" class="kh-gold" data-restart>${L("khRestart")}</button>` : "")
    : s.next ? `<button type="button" class="kh-gold" data-read="${s.next.juz}">${Icons.book(18)} ${L("khReadJuz", { n: s.next.juz })}</button>`
      : s.free ? `<button type="button" class="kh-gold" data-pick>${L("khPick")}</button>` : "";
  return `
    <div class="screen active screen-khatam" data-code="${k.code}" dir="ltr">
      ${header(L("khTitle"), "khatam")}
      <main class="kh-main">
        ${note ? `<p class="kh-note" role="status">${note}</p>` : ""}
        <section class="kh-hero">
          <div class="kh-hero-top">
            <div class="kh-hero-text">
              ${k.round > 1 ? `<small class="kh-round">${L("khRound", { n: k.round })}</small>` : ""}
              <h2 dir="auto">${esc(k.title)}</h2>
              <p>${s.finished ? L("khFinishedLong") : L("khLeft", { free: s.free, reading: s.taken - s.done })}</p>
              ${k.target && !s.finished ? `<p>${L("khBy", { date: dateLabel(k.target) })}</p>` : ""}
            </div>${ring(k)}
          </div>
          <div class="kh-hero-actions">${main}<button type="button" class="kh-ghost" data-share>${Icons.share(18)} ${L(s.finished ? "khShareNews" : "khInvite")}</button></div>
        </section>
        <section>
          <div class="sr-section-head"><h2>${L("khAllJuz")}</h2></div>
          <div class="kh-grid">
            ${k.juz.map((j, i) => {
              const st = !j ? L("khFreeOne") : j.done ? L("khRead") : L("khReading");
              return `<button type="button" class="kh-juz ${j ? (j.done ? "is-done" : "is-taken") : ""} ${j && j.mine ? "is-mine" : ""}" data-juz="${i + 1}" aria-label="${esc(`${L("khJuz", { n: i + 1 })}, ${j ? `${j.n}, ` : ""}${st}`)}">
                <strong>${i + 1}${j && j.done ? Icons.check(14) : ""}</strong><small dir="auto">${j ? esc(j.n) : L("khFreeOne")}</small></button>`;
            }).join("")}
          </div>
          <p class="kh-legend"><span class="l-free">${L("khFreeOne")}</span><span class="l-taken">${L("khReading")}</span><span class="l-done">${L("khRead")}</span></p>
        </section>
        ${people.size ? `<section><div class="sr-section-head"><h2>${L("khPeople")}</h2><span class="sr-count">${people.size}</span></div>
          <ul class="kh-people">${[...people].map(([n, js]) => `<li><strong dir="auto">${esc(n)}</strong><span>${js.map((x) => `<b class="${x.done ? "ok" : ""}">${x.juz}${x.done ? Icons.check(12) : ""}</b>`).join("")}</span></li>`).join("")}</ul></section>` : ""}
        <button type="button" class="kh-quiet" ${k.owner ? "data-remove" : "data-leave"}>${L(k.owner ? "khDelete" : "khLeave")}</button>
      </main>
    </div>`;
}

/** The Home row: the khatam this phone is part of, or an invitation to start one. */
export function khatamHomeTile() {
  const k = GroupKhatam.list().find((x) => !GroupKhatam.stats(x).finished);
  const s = k && GroupKhatam.stats(k);
  const sub = !k ? L("khHomeSub") : s.next ? L("khYourJuz", { n: s.next.juz }) : L("khFree", { n: s.free });
  return `
    <button type="button" class="home-khatam" data-nav="${k ? `khatam/${k.code}` : "khatam"}">
      ${k ? ring(k, 56) : `<span class="home-khatam-icon" aria-hidden="true">${Icons.users(24)}</span>`}
      <span class="home-khatam-text"><strong dir="auto">${k ? esc(k.title) : `${L("khTitle")} <span class="bi-ur" lang="ur" dir="rtl">${ur("khTitle")}</span>`}</strong><small>${sub}</small></span>
      ${Icons.arrowRight(18)}
    </button>`;
}
