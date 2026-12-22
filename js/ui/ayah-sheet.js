/* Baseerah — "More" for one ayah (phone app): personal note, recite and compare,
 * copy. Notes and recordings never leave the phone; a recording is gone as soon
 * as its sheet is closed. */
import { state } from "../core/state.js";
import { t } from "../core/i18n.js";
import { Storage } from "../core/storage.js";
import { audioManager } from "../core/audio.js";
import { OfflineAudio } from "../core/offline-audio.js";
import { ayahText } from "../core/ayah-text.js";
import { Icons } from "./icons.js";
import { sheetShell } from "./share.js";
import { UIComponents } from "./components.js";

const L = (k) => t(k, state.lang);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const MAX_NOTE = 2000;
const MAX_SECONDS = 180;

/** The reader's own note, shown under the ayah. Empty slot when there is none. */
export function noteSlot(s, a) {
  if (state.isKiosk) return "";
  const n = Storage.getNote(s, a);
  return `<div class="ayah-note-slot" data-note-slot="${s}:${a}">${n ? noteHtml(s, a, n.text) : ""}</div>`;
}
const noteHtml = (s, a, text) => `
  <button type="button" class="ayah-note" data-edit-note="${s}:${a}" aria-label="${L("noteEdit")}">
    ${Icons.note(16)}<span dir="auto">${esc(text)}</span>
  </button>`;

function refreshNote(s, a) {
  const n = Storage.getNote(s, a);
  document.querySelectorAll(`[data-note-slot="${s}:${a}"]`).forEach((el) => { el.innerHTML = n ? noteHtml(s, a, n.text) : ""; });
  document.dispatchEvent(new CustomEvent("baseerah:note", { detail: { s, a } }));
}

export const moreButton = (s, a, cls = "btn-ayah-action") =>
  `<button type="button" class="${cls} btn-ayah-more" data-more-ayah="${s}:${a}" aria-label="${L("ayahMore")}" aria-haspopup="dialog">${Icons.more(18)}</button>`;

/** One listener for a reading screen: handles its "more" buttons and its notes. */
export function wireAyahMore(root, surahData) {
  root.addEventListener("click", (e) => {
    const el = e.target.closest("[data-more-ayah], [data-edit-note]");
    if (!el || !root.contains(el)) return;
    e.stopPropagation();
    const [s, a] = (el.getAttribute("data-more-ayah") || el.getAttribute("data-edit-note")).split(":").map(Number);
    const ayah = surahData.ayahs.find((x) => x.number === a);
    if (!ayah) return;
    const info = { s, a, ayah, name: surahData.nameEn };
    if (el.hasAttribute("data-edit-note")) openNoteSheet(info); else openMoreSheet(info);
  }, true);
}

function openMoreSheet(info) {
  const { s, a, ayah, name } = info;
  const has = !!Storage.getNote(s, a);
  const canRecord = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  const opt = (id, icon, title, sub) => `<button type="button" class="share-opt" data-do="${id}">${icon}<span><strong>${L(title)}</strong><small>${L(sub)}</small></span></button>`;
  const { sheet, close } = sheetShell(`${esc(name)} ${s}:${a}`, `
    <div class="share-options">
      ${opt("note", Icons.note(20), has ? "noteEdit" : "noteAdd", "noteAddSub")}
      ${canRecord ? opt("recite", Icons.mic(20), "reciteTitle", "reciteSub") : ""}
      ${opt("copy", Icons.copy(20), "ayahCopy", "ayahCopySub")}
    </div>`);
  sheet.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-do]");
    if (!b) return;
    const what = b.getAttribute("data-do");
    close();
    if (what === "note") openNoteSheet(info);
    else if (what === "recite") openReciteSheet(info);
    else {
      const plain = (x) => String(x || "").replace(/\[\d+\]/g, "").trim();
      const text = [ayahText(ayah), plain(ayah.ur), plain(ayah.en), `— Quran ${s}:${a}`].filter(Boolean).join("\n\n");
      try { await navigator.clipboard.writeText(text); UIComponents.showToast(L("copiedToClipboard")); } catch (_) { UIComponents.showToast(L("copyFailed")); }
    }
  });
  const first = sheet.querySelector("[data-do]");
  if (first) first.focus({ preventScroll: true });
}

export function openNoteSheet({ s, a, name }) {
  const old = Storage.getNote(s, a);
  const { sheet, close } = sheetShell(`${L("noteTitle")} · ${esc(name)} ${s}:${a}`, `
    <form class="note-form">
      <textarea id="note-text" dir="auto" rows="6" maxlength="${MAX_NOTE}" placeholder="${esc(L("notePh"))}" aria-label="${L("noteTitle")}">${old ? esc(old.text) : ""}</textarea>
      <p class="settings-help-text">${L("notePrivate")}</p>
      <div class="note-actions">
        ${old ? `<button type="button" class="note-delete">${Icons.trash(16)} <span>${L("noteDelete")}</span></button>` : ""}
        <button type="submit" class="hd-btn-primary">${L("noteSave")}</button>
      </div>
    </form>`);
  const ta = sheet.querySelector("textarea");
  const done = (msg) => { refreshNote(s, a); close(); UIComponents.showToast(L(msg)); };
  sheet.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = ta.value.trim();
    if (!text && !old) { close(); return; }
    if (!Storage.setNote(s, a, text)) { UIComponents.showToast(L("noteFailed")); return; }
    done(text ? "noteSaved" : "noteDeleted");
  });
  const del = sheet.querySelector(".note-delete");
  if (del) del.addEventListener("click", () => { Storage.setNote(s, a, ""); done("noteDeleted"); });
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(ta.value.length, ta.value.length);
}

/* ---------- recite and compare ---------- */
export function openReciteSheet({ s, a, ayah, name }) {
  audioManager.stop();
  const { sheet, close } = sheetShell(`${L("reciteTitle")} · ${esc(name)} ${s}:${a}`, `
    <div class="recite">
      <p class="recite-ar" lang="ar" dir="rtl">${esc(ayahText(ayah))}</p>
      <button type="button" class="recite-mic" aria-label="${L("reciteStart")}">${Icons.mic(34)}</button>
      <p class="recite-status" role="status" aria-live="polite">${L("reciteReady")}</p>
      <div class="recite-play">
        <button type="button" class="recite-btn" data-play-what="qari">${Icons.play(18)} <span>${L("reciteQari")}</span></button>
        <button type="button" class="recite-btn" data-play-what="me" disabled>${Icons.play(18)} <span>${L("reciteMe")}</span></button>
        <button type="button" class="recite-btn recite-both" data-play-what="both" disabled>${Icons.repeat(18)} <span>${L("reciteBoth")}</span></button>
      </div>
      <p class="settings-help-text">${L("recitePrivate")}</p>
    </div>`);
  const mic = sheet.querySelector(".recite-mic");
  const status = sheet.querySelector(".recite-status");
  const buttons = [...sheet.querySelectorAll("[data-play-what]")];
  let rec = null, stream = null, mineUrl = "", player = null, timer = null, token = 0, gone = false;

  const freeMic = () => { if (stream) stream.getTracks().forEach((x) => x.stop()); stream = null; };
  const stopPlaying = () => {
    token++;
    if (player) { player.pause(); player = null; }
    buttons.forEach((b) => b.classList.remove("is-on"));
  };
  const cleanUp = () => {
    if (gone) return;
    gone = true;
    clearInterval(timer);
    if (rec && rec.state !== "inactive") { rec.onstop = null; rec.stop(); }
    freeMic();
    stopPlaying();
    if (mineUrl) URL.revokeObjectURL(mineUrl);
  };
  // However the sheet is closed (button, Back, pull down, new page): stop the microphone.
  const watch = new MutationObserver(() => { if (!sheet.isConnected) { watch.disconnect(); cleanUp(); } });
  watch.observe(document.body, { childList: true });
  window.addEventListener("hashchange", () => { if (sheet.isConnected) close(); }, { once: true });

  const playOne = (src) => new Promise((resolve, reject) => {
    const el = new Audio(src);
    player = el;
    el.onended = resolve;
    el.onerror = () => reject(new Error("audio"));
    el.onpause = () => { if (!el.ended) resolve(); };
    el.play().catch(reject);
  });
  const playQari = async (my) => {
    for (const url of audioManager.getPlayUrls(s, a)) {
      if (my !== token) return;
      const cached = await OfflineAudio.getCachedAudioBlobUrl(url).catch(() => null);
      try { await playOne(cached || url); return; } catch (_) { /* next source */ } finally { if (cached) URL.revokeObjectURL(cached); }
    }
    if (my === token) status.textContent = L("reciteQariOffline");
  };

  buttons.forEach((b) => b.addEventListener("click", async () => {
    const what = b.getAttribute("data-play-what");
    const wasOn = b.classList.contains("is-on");
    stopPlaying();
    if (wasOn || (rec && rec.state === "recording")) return;
    const my = token;
    b.classList.add("is-on");
    try {
      if (what !== "me") await playQari(my);
      if (what !== "qari" && my === token) await playOne(mineUrl);
    } catch (_) { /* playback was stopped */ }
    if (my === token) b.classList.remove("is-on");
  }));

  const pickType = () => ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((x) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(x)) || "";
  const clock = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;

  mic.addEventListener("click", async () => {
    if (rec && rec.state === "recording") { rec.stop(); return; }
    stopPlaying();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      status.textContent = e && e.name === "NotFoundError" ? L("reciteNoMic") : L("reciteBlocked");
      return;
    }
    if (gone) { freeMic(); return; }
    const chunks = [];
    const type = pickType();
    rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      clearInterval(timer);
      freeMic();
      mic.classList.remove("is-recording");
      mic.innerHTML = Icons.mic(34);
      mic.setAttribute("aria-label", L("reciteAgain"));
      if (!chunks.length) { status.textContent = L("reciteReady"); return; }
      if (mineUrl) URL.revokeObjectURL(mineUrl);
      mineUrl = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || type || "audio/webm" }));
      buttons.forEach((b) => { b.disabled = false; });
      status.textContent = L("reciteDone");
    };
    const started = Date.now();
    buttons.forEach((b) => { b.disabled = true; });
    rec.start();
    mic.classList.add("is-recording");
    mic.innerHTML = Icons.stop(34);
    mic.setAttribute("aria-label", L("reciteStop"));
    status.textContent = `${L("reciteRecording")} 0:00`;
    timer = setInterval(() => {
      const sec = Math.floor((Date.now() - started) / 1000);
      status.textContent = `${L("reciteRecording")} ${clock(sec)}`;
      if (sec >= MAX_SECONDS && rec.state === "recording") rec.stop();
    }, 500);
  });
  mic.focus({ preventScroll: true });
}
