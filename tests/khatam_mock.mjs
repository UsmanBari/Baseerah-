// In-memory stand-in for Netlify Blobs with etags, used by the Group Khatam tests.
export function mockKhatamStore() {
  const m = new Map(); let n = 0;
  return {
    m,
    async get(k) { const v = m.get(k); return v ? JSON.parse(v.data) : null; },
    async getWithMetadata(k) { const v = m.get(k); return v ? { data: JSON.parse(v.data), etag: v.etag, metadata: {} } : null; },
    async set(k, data, o = {}) {
      await new Promise((r) => setTimeout(r, 1));
      const cur = m.get(k);
      if (o.onlyIfNew && cur) return { modified: false };
      if (o.onlyIfMatch && (!cur || cur.etag !== o.onlyIfMatch)) return { modified: false };
      m.set(k, { data, etag: `"${++n}"` });
      return { modified: true, etag: `"${n}"` };
    },
    async delete(k) { m.delete(k); },
    async list() { return { blobs: [...m.keys()].map((key) => ({ key })) }; }
  };
}
