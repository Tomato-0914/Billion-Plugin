// 测试用的内存 Redis，只实现插件用到的命令
export function mockRedis () {
  const kv = new Map()
  const hash = k => { if (!kv.has(k)) kv.set(k, {}); return kv.get(k) }
  return {
    _kv: kv,
    async get (k) { return kv.has(k) ? String(kv.get(k)) : null },
    async set (k, v, opt = {}) {
      if (opt.NX && kv.has(k)) return null
      kv.set(k, v)
      return 'OK'
    },
    async del (k) { return kv.delete(k) ? 1 : 0 },
    async incr (k) { const v = Number(kv.get(k) || 0) + 1; kv.set(k, v); return v },
    async decr (k) { const v = Number(kv.get(k) || 0) - 1; kv.set(k, v); return v },
    async expire () {},
    async hSet (k, f, v) {
      const h = hash(k)
      if (typeof f === 'object') Object.assign(h, Object.fromEntries(Object.entries(f).map(([a, b]) => [a, String(b)])))
      else h[f] = String(v)
    },
    async hGet (k, f) { return kv.get(k)?.[f] ?? null },
    async hGetAll (k) { return { ...(kv.get(k) || {}) } },
    async hDel (k, f) { const h = kv.get(k); if (!h || !(f in h)) return 0; delete h[f]; return 1 },
    async hIncrBy (k, f, n) { const h = hash(k); h[f] = String(Number(h[f] || 0) + n); return Number(h[f]) },
    async sMembers (k) { return [...(kv.get(k) || [])] },
    async sAdd (k, list) { if (!kv.has(k)) kv.set(k, new Set()); for (const x of [].concat(list)) kv.get(k).add(x) },
    async sRem (k, list) { for (const x of [].concat(list)) kv.get(k)?.delete(x) }
  }
}
