/* Baseerah — once a day: remove group khatams nobody has touched for KEEP_DAYS. */
import { getKhatamStore, KEEP_DAYS } from "../lib/khatam-common.mjs";

export async function cleanKhatams(options = {}) {
  const store = getKhatamStore(options);
  const limit = (options.now || Date.now()) - KEEP_DAYS * 864e5;
  let removed = 0;
  const { blobs } = await store.list();
  for (const { key } of blobs) {
    const k = await store.get(key, { type: "json" });
    if (k && k.updated < limit) { await store.delete(key); removed++; }
  }
  return removed;
}

export default async () => {
  try { console.info("khatam-cleanup removed", await cleanKhatams()); } catch (e) { console.error("khatam-cleanup", e && e.message); }
};
export const config = { schedule: "17 21 * * *" };
