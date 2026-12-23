/* Baseerah — Group Khatam on this phone: which khatams it is part of, the last
 * known state of each (so they open offline), and calls to the server. */
const LIST = "baseerah_khatams";
const KEY = "baseerah_khatam_key";
const NAME = "baseerah_khatam_name";
const SITE = "https://basseerah.netlify.app";
export const CODE_RE = /^[A-HJKMNP-Z2-9]{8}$/;

const read = (k, fallback) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fallback; } catch (_) { return fallback; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } };

export class KhatamError extends Error {
  constructor(code, khatam) { super(code); this.code = code; this.khatam = khatam; }
}

export const GroupKhatam = {
  /** Random key that proves "this is my juz". Made here, never shown. */
  key() {
    let k = read(KEY, "");
    if (!/^[a-f0-9]{32}$/.test(k)) {
      k = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
      write(KEY, k);
    }
    return k;
  },
  name() { return String(read(NAME, "") || ""); },
  setName(n) { write(NAME, String(n).slice(0, 24)); },

  list() { const v = read(LIST, []); return Array.isArray(v) ? v.filter((k) => k && CODE_RE.test(k.code) && Array.isArray(k.juz)) : []; },
  get(code) { return this.list().find((k) => k.code === code) || null; },
  /** Remember the newest state; the last one used comes first. */
  keep(k) {
    write(LIST, [{ ...k, seen: Date.now() }, ...this.list().filter((x) => x.code !== k.code)].slice(0, 20));
    document.dispatchEvent(new CustomEvent("baseerah:khatam", { detail: k }));
    return k;
  },
  forget(code) { write(LIST, this.list().filter((x) => x.code !== code)); },

  async call(op, data = {}, retry = 2) {
    let res;
    try {
      res = await fetch("/.netlify/functions/khatam", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ op, key: this.key(), ...data })
      });
    } catch (_) { throw new KhatamError("offline"); }
    let body = null;
    try { body = await res.json(); } catch (_) { /* not our server's answer */ }
    if (res.ok && body && (body.code || body.removed)) return body.code ? this.keep(body) : body;
    const error = (body && body.error) || "server";
    if (error === "busy" && retry) {
      await new Promise((r) => setTimeout(r, 300));
      return this.call(op, data, retry - 1);
    }
    if (body && body.khatam) this.keep(body.khatam);
    throw new KhatamError(error, body && body.khatam);
  },

  url(code) { return `${SITE}/#khatam/${code}`; },
  /** Accepts a code or a whole pasted link. */
  parseCode(text) {
    const s = String(text || "").trim().toUpperCase();
    const m = s.match(/KHATAM\/([A-HJKMNP-Z2-9]{8})(?![A-Z0-9])/);
    const c = m ? m[1] : s.replace(/[\s-]/g, "");
    return CODE_RE.test(c) ? c : "";
  },
  stats(k) {
    const done = k.juz.filter((j) => j && j.done).length;
    const taken = k.juz.filter(Boolean).length;
    const mine = k.juz.map((j, i) => (j && j.mine ? { juz: i + 1, done: j.done } : null)).filter(Boolean);
    return { done, taken, free: 30 - taken, mine, next: mine.find((m) => !m.done) || null, finished: done === 30, people: new Set(k.juz.filter(Boolean).map((j) => j.n)).size };
  },
  /** Where to start reading a juz: the last place read, if it is inside it. */
  start(juz, lastRead) {
    const j = ((window.BASEERAH_METADATA || {}).juzs || [])[juz - 1];
    if (!j) return null;
    const n = (r) => r.surah * 1000 + r.ayah;
    if (lastRead && lastRead.surah) {
      const at = { surah: Number(lastRead.surah), ayah: Number(lastRead.ayah) || 1 };
      if (n(at) > n(j.start) && n(at) <= n(j.end)) return { ...at, resumed: true };
    }
    return { ...j.start, resumed: false };
  }
};
