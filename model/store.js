// Redis 存储
// Yz:billion:cards:{用户}  hash  编号 -> 稀有度|获得时间
// Yz:billion:daily:{用户}:{日期}  今日已开包数
const PREFIX = 'Yz:billion'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
}

// 占用一次今日次数，超出时退回并返回 false
export async function useDaily (uid, limit) {
  const key = `${PREFIX}:daily:${uid}:${today()}`
  const used = await redis.incr(key)
  if (used === 1) await redis.expire(key, 2 * 24 * 3600)
  if (used > limit) {
    await redis.decr(key)
    return false
  }
  return used
}

export async function addCard (uid, id, rarity) {
  await redis.hSet(`${PREFIX}:cards:${uid}`, String(id), `${rarity}|${Date.now()}`)
}

// 返回 { rarity, time }，没有这张卡时返回 null
export async function getCard (uid, id) {
  const v = await redis.hGet(`${PREFIX}:cards:${uid}`, String(id))
  if (!v) return null
  const [rarity, time] = v.split('|').map(Number)
  return { rarity, time }
}

// [{ id, rarity, time }]
export async function listCards (uid) {
  const all = await redis.hGetAll(`${PREFIX}:cards:${uid}`)
  return Object.entries(all || {}).map(([id, v]) => {
    const [rarity, time] = v.split('|').map(Number)
    return { id: Number(id), rarity, time }
  })
}
