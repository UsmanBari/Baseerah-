/* Baseerah — POST /.netlify/functions/khatam   { op, code, key, ... }
 *   create  { title, name, target }      start a khatam, returns its code
 *   view    {}                           current state
 *   claim   { juz, name }                take a free juz
 *   done    { juz, done }                mark as read / not read (yours, or any if you started it)
 *   release { juz }                      give a juz back (same rule)
 *   restart { target }                   new round, once all 30 are read (starter only)
 *   remove  {}                           delete it for everyone (starter only)
 */
import { json, isRateLimited } from "../lib/push-common.mjs";
import {
  getKhatamStore, newCode, memberId, cleanText, cleanDate, validKey, newKhatam, publicView, CODE_RE, JUZ_COUNT
} from "../lib/khatam-common.mjs";

const fail = (status, error, extra) => json(status, { error, ...extra });

/** Changes one record safely: if someone else saved first, read again and retry. */
async function change(store, code, edit) {
  for (let i = 0; i < 6; i++) {
    const found = await store.getWithMetadata(code, { type: "json" });
    if (!found) return { status: 404, error: "not_found" };
    const k = found.data;
    const problem = edit(k);
    if (problem) return { ...problem, k };
    k.updated = Date.now();
    const saved = await store.set(code, JSON.stringify(k), { onlyIfMatch: found.etag });
    if (saved && saved.modified === false) {
      await new Promise((r) => setTimeout(r, 20 + Math.random() * 60 * (i + 1)));
      continue;
    }
    return { k };
  }
  return { status: 503, error: "busy" };
}

export async function handleKhatam(req, context = {}, options = {}) {
  if (req.method !== "POST") return fail(405, "method");
  if (Number(req.headers.get("content-length") || 0) > 4000) return fail(413, "too_large");
  let body;
  try {
    const raw = await req.text();
    if (raw.length > 4000) return fail(413, "too_large");
    body = JSON.parse(raw);
  } catch (_) { return fail(400, "bad_json"); }
  if (!body || typeof body !== "object" || !validKey(body.key)) return fail(400, "bad_key");
  const { op, key } = body;

  try {
    const store = getKhatamStore(options);

    if (op === "create") {
      const title = cleanText(body.title, 50);
      const name = cleanText(body.name, 24);
      const target = cleanDate(body.target);
      if (!title) return fail(400, "need_title");
      if (!name) return fail(400, "need_name");
      if (target === undefined) return fail(400, "bad_date");
      // Many phones share one address on mobile networks, so that limit is generous.
      if (isRateLimited(`kc:${key}`, 10) || isRateLimited(`kci:${context.ip || "-"}`, 60)) return fail(429, "slow_down");
      for (let i = 0; i < 5; i++) {
        const code = newCode();
        const k = newKhatam({ title, by: name, target, owner: memberId(code, key), now: Date.now() });
        const saved = await store.set(code, JSON.stringify(k), { onlyIfNew: true });
        if (saved && saved.modified === false) continue;
        return json(200, publicView(code, k, memberId(code, key)));
      }
      return fail(503, "busy");
    }

    const code = typeof body.code === "string" ? body.code.toUpperCase() : "";
    if (!CODE_RE.test(code)) return fail(404, "not_found");
    const me = memberId(code, key);
    if (isRateLimited(`kv:${key}`, 900)) return fail(429, "slow_down");

    if (op === "view") {
      const k = await store.get(code, { type: "json" });
      return k ? json(200, publicView(code, k, me)) : fail(404, "not_found");
    }

    if (op === "remove") {
      const k = await store.get(code, { type: "json" });
      if (!k) return json(200, { removed: true });
      if (k.owner !== me) return fail(403, "not_yours");
      await store.delete(code);
      return json(200, { removed: true });
    }

    const n = body.juz;
    const needsJuz = ["claim", "done", "release"].includes(op);
    if (needsJuz && !(Number.isInteger(n) && n >= 1 && n <= JUZ_COUNT)) return fail(400, "bad_juz");
    let edit;
    if (op === "claim") {
      const name = cleanText(body.name, 24);
      if (!name) return fail(400, "need_name");
      edit = (k) => {
        const j = k.juz[n - 1];
        if (j) return { status: 409, error: "taken" };
        k.juz[n - 1] = { n: name, m: me, d: 0 };
        return null;
      };
    } else if (op === "done" || op === "release") {
      edit = (k) => {
        const j = k.juz[n - 1];
        if (!j) return { status: 409, error: "changed" };
        if (j.m !== me && k.owner !== me) return { status: 403, error: "not_yours" };
        if (op === "release") k.juz[n - 1] = null;
        else j.d = body.done === false ? 0 : Date.now();
        return null;
      };
    } else if (op === "restart") {
      const target = cleanDate(body.target);
      if (target === undefined) return fail(400, "bad_date");
      edit = (k) => {
        if (k.owner !== me) return { status: 403, error: "not_yours" };
        if (!k.juz.every((j) => j && j.d)) return { status: 409, error: "not_finished" };
        k.round += 1;
        k.target = target;
        k.juz = Array(JUZ_COUNT).fill(null);
        return null;
      };
    } else return fail(400, "bad_op");

    const r = await change(store, code, edit);
    // On a refusal the phone still gets the current list, so its screen is right.
    if (r.error) return fail(r.status, r.error, r.k ? { khatam: publicView(code, r.k, me) } : {});
    return json(200, publicView(code, r.k, me));
  } catch (err) {
    console.error("khatam:", op, err && err.message);
    return fail(500, "server");
  }
}

export default (req, context) => handleKhatam(req, context);
