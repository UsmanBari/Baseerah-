// Group Khatam server rules.
import assert from "node:assert";
import { handleKhatam } from "../netlify/functions/khatam.mjs";
import { cleanKhatams } from "../netlify/functions/khatam-cleanup.mjs";
import { cleanText } from "../netlify/lib/khatam-common.mjs";
import { mockKhatamStore } from "./khatam_mock.mjs";

const store = mockKhatamStore();
const key = (c) => c.repeat(32);
const [A, B, C] = [key("a"), key("b"), key("c")];
const call = async (body, raw) => {
  const r = await handleKhatam(new Request("https://x.test/f", { method: "POST", body: raw ?? JSON.stringify(body) }), { ip: "1.1.1.1" }, { store });
  return { status: r.status, ...(await r.json()) };
};

// create + validation
assert.strictEqual((await call(null, "{oops")).status, 400);
assert.strictEqual((await call({ op: "create", key: "short", title: "x", name: "y" })).error, "bad_key");
assert.strictEqual((await call({ op: "create", key: A, title: "  ", name: "y" })).error, "need_title");
assert.strictEqual((await call({ op: "create", key: A, title: "x", name: "y", target: "2026-02-31" })).error, "bad_date");
assert.strictEqual((await call({ op: "create", key: A, title: "x".repeat(5000), name: "y" })).status, 413);
const k = await call({ op: "create", key: A, title: "Family\u202E khatam\n", name: "Ali" });
assert.strictEqual(k.status, 200);
assert.match(k.code, /^[A-HJKMNP-Z2-9]{8}$/);
assert.strictEqual(k.title, "Family khatam", "hidden characters removed");
assert.strictEqual(k.owner, true);
assert.strictEqual(cleanText("احمد", 24), "احمد");

// nobody ever sees ids; an unknown code tells nothing
const seen = await call({ op: "view", key: B, code: k.code.toLowerCase() });
assert.strictEqual(seen.owner, false);
assert(!JSON.stringify(seen).match(/[a-f0-9]{32}/), "no member ids leave the server");
assert.strictEqual((await call({ op: "view", key: B, code: "ZZZZZZZZ" })).status, 404);

// 30 phones want the same juz in the same moment: exactly one gets it
const race = await Promise.all(Array.from({ length: 30 }, (_, i) => call({ op: "claim", key: (i + 16).toString(16).padStart(2, "0").repeat(16), code: k.code, juz: 1, name: `P${i}` })));
assert.strictEqual(race.filter((r) => r.status === 200).length, 1, "one winner");
assert(race.filter((r) => r.status !== 200).every((r) => ["taken", "busy"].includes(r.error)));
// different juz at the same moment: none is lost
const multi = await Promise.all([5, 6, 7].map((j) => call({ op: "claim", key: B, code: k.code, juz: j, name: "Bilal" })));
assert(multi.every((r) => r.status === 200));
const now = await call({ op: "view", key: B, code: k.code });
assert.deepStrictEqual([5, 6, 7].map((j) => now.juz[j - 1]), Array(3).fill({ n: "Bilal", done: false, mine: true }));

// permissions
assert.strictEqual((await call({ op: "done", key: C, code: k.code, juz: 5 })).status, 403);
assert.strictEqual((await call({ op: "release", key: C, code: k.code, juz: 5 })).status, 403);
assert.strictEqual((await call({ op: "remove", key: B, code: k.code })).status, 403);
assert.strictEqual((await call({ op: "restart", key: A, code: k.code })).error, "not_finished");
assert.strictEqual((await call({ op: "done", key: B, code: k.code, juz: 5 })).juz[4].done, true);
assert.strictEqual((await call({ op: "done", key: B, code: k.code, juz: 5, done: false })).juz[4].done, false);
assert.strictEqual((await call({ op: "release", key: A, code: k.code, juz: 6 })).juz[5], null, "the starter can free a juz");
for (const juz of [0, 31, 1.5, "3", null]) assert.strictEqual((await call({ op: "claim", key: B, code: k.code, juz, name: "x" })).error, "bad_juz");
const taken = await call({ op: "claim", key: C, code: k.code, juz: 5, name: "x" });
assert(taken.status === 409 && taken.khatam.juz[4].n === "Bilal", "a refusal brings the current list");

// finish, new round, delete, clean-up
for (let j = 1; j <= 30; j++) { await call({ op: "claim", key: C, code: k.code, juz: j, name: "Sara" }); await call({ op: "done", key: A, code: k.code, juz: j }); }
assert.strictEqual((await call({ op: "restart", key: B, code: k.code })).status, 403);
const again = await call({ op: "restart", key: A, code: k.code });
assert(again.round === 2 && again.juz.every((j) => j === null));
const other = await call({ op: "create", key: B, title: "Class", name: "B" });
assert.strictEqual(await cleanKhatams({ store }), 0, "active ones stay");
assert.strictEqual((await call({ op: "remove", key: A, code: k.code })).removed, true);
assert.strictEqual((await call({ op: "view", key: A, code: k.code })).status, 404);
assert.strictEqual(await cleanKhatams({ store, now: Date.now() + 121 * 864e5 }), 1);
assert.strictEqual((await call({ op: "view", key: B, code: other.code })).status, 404);
console.log("PASS: Group Khatam server");
