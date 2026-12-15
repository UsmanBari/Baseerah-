/* Baseerah — Hands-free listen mode
 * Plays each ayah in Arabic (the chosen reciter), then its recorded translation
 * (Urdu: Shamshad Ali Khan, English: Sahih International read by Ibrahim Walk,
 * both from everyayah.com), then moves on, surah after surah. One <audio>
 * element is reused so playback keeps going with the screen locked. */
import { audioManager } from "./audio.js";
import { state } from "./state.js";
import { Storage } from "./storage.js";
import { t } from "./i18n.js";

const TR_FOLDERS = {
  ur: "translations/urdu_shamshad_ali_khan_46kbps",
  en: "English/Sahih_Intnl_Ibrahim_Walk_192kbps"
};
const OFFLINE_AUDIO = "baseerah-offline-audio-v1";
const pad = (n) => String(n).padStart(3, "0");

function surahInfo(s) {
  const idx = (typeof window !== "undefined" && window.BASEERAH_INDEX) || [];
  return idx[s - 1] || { number: s, nameEn: `Surah ${s}`, nameAr: "", ayahCount: 7 };
}

export function listenPrefs() {
  const l = state.settings.listen || {};
  return {
    surah: Number.isInteger(l.surah) && l.surah >= 1 && l.surah <= 114 ? l.surah : 1,
    ayah: Number.isInteger(l.ayah) && l.ayah >= 1 ? l.ayah : 1,
    tr: ["ur", "en", "off"].includes(l.tr) ? l.tr : (state.lang === "ur" ? "ur" : "en"),
    continuous: l.continuous !== false
  };
}
export function saveListenPrefs(patch) {
  state.settings.listen = { ...listenPrefs(), ...patch };
  Storage.saveSettings(state.settings);
}

class ListenPlayer {
  constructor() {
    this.audio = null;
    this.surah = 1;
    this.ayah = 1;
    this.part = "ar";          // "bism" | "ar" | "tr"
    this.playing = false;
    this.listeners = new Set();
    this.sleepAt = 0;
    this.blobUrl = null;
    this.token = 0;
  }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { const st = this.snapshot(); this.listeners.forEach((fn) => { try { fn(st); } catch (_) { /* ignore */ } }); }
  snapshot() {
    return { surah: this.surah, ayah: this.ayah, part: this.part, playing: this.playing,
      total: surahInfo(this.surah).ayahCount, sleepAt: this.sleepAt, sleepMinutes: this.sleepAt ? this.sleepMinutes : 0 };
  }

  ensureAudio() {
    if (this.audio) return this.audio;
    const a = new Audio();
    a.preload = "auto";
    a.addEventListener("ended", () => this.advance());
    a.addEventListener("play", () => { this.playing = true; this.mediaSession(); this.emit(); });
    a.addEventListener("pause", () => { if (!a.ended) { this.playing = false; this.emit(); } });
    this.audio = a;
    return a;
  }

  /** Start (or jump) to surah:ayah. */
  start(surah, ayah = 1) {
    audioManager.stop(); // never two voices at once
    this.surah = surah;
    this.ayah = ayah;
    const needsBism = ayah === 1 && surah !== 1 && surah !== 9;
    this.part = needsBism ? "bism" : "ar";
    saveListenPrefs({ surah, ayah });
    this.playCurrent();
  }

  urlsFor() {
    if (this.part === "bism") return audioManager.getBismillahUrls();
    if (this.part === "ar") return audioManager.getPlayUrls(this.surah, this.ayah);
    const folder = TR_FOLDERS[listenPrefs().tr];
    return folder ? [`https://everyayah.com/data/${folder}/${pad(this.surah)}${pad(this.ayah)}.mp3`] : [];
  }

  async playCurrent() {
    const a = this.ensureAudio();
    const token = ++this.token;
    const urls = this.urlsFor();
    for (const url of urls) {
      if (token !== this.token) return;
      let src = url;
      try {
        if (typeof caches !== "undefined") {
          const hit = await (await caches.open(OFFLINE_AUDIO)).match(url);
          if (hit) {
            if (this.blobUrl) URL.revokeObjectURL(this.blobUrl);
            this.blobUrl = URL.createObjectURL(await hit.blob());
            src = this.blobUrl;
          }
        }
      } catch (_) { /* no cache: stream */ }
      if (token !== this.token) return;
      a.src = src;
      a.playbackRate = this.part === "tr" ? 1 : (audioManager.getPlaybackRate ? audioManager.getPlaybackRate() : 1);
      try {
        await a.play();
        return;
      } catch (err) {
        if (err && err.name === "NotAllowedError") { this.playing = false; this.emit(); return; }
        // try the next source
      }
    }
    if (token !== this.token) return;
    // Nothing could play: a missing translation file is skipped, a missing ayah stops.
    if (this.part === "tr" || this.part === "bism") { this.advance(); return; }
    this.playing = false;
    this.emit();
    if (typeof window !== "undefined" && window.UIComponents) {
      window.UIComponents.showToast(t(navigator.onLine === false ? "audioOfflineNotice" : "audioErrorNotice", state.lang));
    }
  }

  advance() {
    if (this.sleepAt && Date.now() >= this.sleepAt) { this.sleepAt = 0; this.sleepMinutes = 0; this.pause(); return; }
    const tr = listenPrefs().tr;
    if (this.part === "bism") { this.part = "ar"; }
    else if (this.part === "ar" && tr !== "off") { this.part = "tr"; }
    else {
      const total = surahInfo(this.surah).ayahCount;
      if (this.ayah < total) { this.ayah++; }
      else if (listenPrefs().continuous && this.surah < 114) { this.surah++; this.ayah = 1; }
      else { this.playing = false; this.part = "ar"; this.emit(); return; }
      this.part = this.ayah === 1 && this.surah !== 1 && this.surah !== 9 ? "bism" : "ar";
      saveListenPrefs({ surah: this.surah, ayah: this.ayah });
    }
    this.emit();
    this.playCurrent();
  }

  toggle() {
    if (!this.audio || !this.audio.src) { this.start(this.surah, this.ayah); return; }
    if (this.audio.paused) {
      audioManager.stop();
      this.audio.play().catch(() => this.playCurrent());
    } else this.pause();
  }

  pause() { if (this.audio) this.audio.pause(); this.playing = false; this.emit(); }

  stop() {
    this.token++;
    if (this.audio) { this.audio.pause(); this.audio.removeAttribute("src"); try { this.audio.load(); } catch (_) { /* ignore */ } }
    this.playing = false;
    this.sleepAt = 0;
    this.emit();
  }

  next() {
    const total = surahInfo(this.surah).ayahCount;
    if (this.ayah < total) this.start(this.surah, this.ayah + 1);
    else if (this.surah < 114) this.start(this.surah + 1, 1);
  }

  prev() {
    if (this.ayah > 1) this.start(this.surah, this.ayah - 1);
    else if (this.surah > 1) this.start(this.surah - 1, surahInfo(this.surah - 1).ayahCount);
  }

  setSleep(minutes) {
    this.sleepAt = minutes > 0 ? Date.now() + minutes * 60000 : 0;
    this.sleepMinutes = minutes > 0 ? minutes : 0;
    this.emit();
  }

  mediaSession() {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    const info = surahInfo(this.surah);
    const part = this.part === "tr" ? (listenPrefs().tr === "ur" ? "Urdu translation" : "English translation") : "Arabic";
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${info.nameEn} ${this.surah}:${this.ayah}`,
        artist: `Baseerah · ${part}`,
        album: "Listen mode",
        artwork: [{ src: "./icons/icon-512.png", sizes: "512x512", type: "image/png" }]
      });
      navigator.mediaSession.setActionHandler("play", () => this.toggle());
      navigator.mediaSession.setActionHandler("pause", () => this.pause());
      navigator.mediaSession.setActionHandler("nexttrack", () => this.next());
      navigator.mediaSession.setActionHandler("previoustrack", () => this.prev());
    } catch (_) { /* older browsers */ }
  }
}

export const listenPlayer = new ListenPlayer();
