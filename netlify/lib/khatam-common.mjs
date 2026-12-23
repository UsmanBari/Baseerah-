/* Baseerah — Group Khatam: storage and rules.
 * One small record per khatam, found only by its 8-letter code. People are
 * recognised by a random key kept on their own phone; only a hash of it is
 * stored, so nobody can act for someone else and there are no accounts. */
import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

export const KHATAM_STORE = "group-khatam";
export const JUZ_COUNT = 30;
export const KEEP_DAYS = 120;               // removed this long after the last change
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no I, L, O, 0, 1: easy to read aloud

export const CODE_RE = /^[A-HJKMNP-Z2-9]{8}$/;
const KEY_RE = /^[a-f0-9]{32}$/;

export function getKhatamStore(options = {}) {
  if (options.store) return options.store;
  if (globalThis.__MOCK_KHATAM_STORE) return globalThis.__MOCK_KHATAM_STORE;
  // Strong consistency: two people must never see an old list and take the same juz.
  return getStore({ name: KHATAM_STORE, consistency: "strong" });
}

export function newCode() {
  let s = "";
  while (s.length < 8) s += LETTERS[crypto.randomInt(LETTERS.length)];
  return s;
}

export function memberId(code, key) {
  return crypto.createHash("sha256").update(`${code}:${key}`).digest("hex").slice(0, 32);
}

/** One line of ordinary text: no control, invisible or direction-changing characters. */
export function cleanText(value, max) {
  if (typeof value !== "string") return "";
  const s = value.normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Co}\p{Zl}\p{Zp}]/gu, (c) => (c === "\u200C" || c === "\u200D" ? c : " ")).replace(/\s+/g, " ").trim();
  return [...s].slice(0, max).join("").trim();
}

export function validKey(key) { return typeof key === "string" && KEY_RE.test(key); }

export function cleanDate(value, now = Date.now()) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const ts = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(ts) || new Date(ts).toISOString().slice(0, 10) !== value) return undefined;
  // Up to a day in the past allows for time zones.
  if (ts < now - 2 * 864e5 || ts > now + 400 * 864e5) return undefined;
  return value;
}

export function newKhatam({ title, by, target, owner, now }) {
  return { v: 1, title, by, owner, target: target || null, round: 1, created: now, updated: now, juz: Array(JUZ_COUNT).fill(null) };
}

/** What a phone may see. Never the stored ids. */
export function publicView(code, k, me) {
  return {
    code, title: k.title, by: k.by, target: k.target, round: k.round, updated: k.updated,
    owner: k.owner === me,
    juz: k.juz.map((j) => (j ? { n: j.n, done: !!j.d, mine: j.m === me } : null))
  };
}
