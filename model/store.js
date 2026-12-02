// Redis 存储
// Yz:billion:cards:{用户}         hash  种子 -> 稀有度|获得时间|卡包|名人（普通人为空）|序号
// Yz:billion:seq:{用户}           该用户已用到的卡片序号（玩家看到、输入的是序号，种子只在内部生成人物用）
// Yz:billion:user:{用户}          hash  exp 经验、draws 开包数、lv 已发过奖励的等级、p2/p3/p4 保底计数、sign 签到日期、
//                                       last 最近开包日期、streak/best 连续开包天数、night/early 半夜/清晨开包次数、signs 签到天数
// Yz:billion:bag:{用户}           hash  卡包 -> 数量
// Yz:billion:ach:{用户}           set   已达成的成就
// Yz:billion:fav:{用户}           set   收藏的卡片编号
// Yz:billion:quota:{用户}:{卡包}:{周期}  免费额度已用数量（日、周、月）
// Yz:billion:group:{群}           set   在这个群用过开包指令的人（群排行用）
// Yz:billion:names               hash  用户 -> 最近一次的昵称
// Yz:billion:reveal:{用户}        一包多张时还没看完的卡（JSON，6 小时过期）
// Yz:billion:merged:{openid}     QQBot 用户绑定 QQ 后，openid 下的数据已并入的 QQ 号（旧数据保留不删）
const PREFIX = 'Yz:billion'

// offset：往前后推几天（-1 为昨天）
export const today = (offset = 0) => {
  const d = new Date(Date.now() + offset * 864e5)
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
}

// ---- 免费额度：按天、周（周一开始）、月重置 ----
const pad = n => String(n).padStart(2, '0')
export function periodKey (per) {
  const d = new Date()
  if (per === 'day') return today()
  if (per === 'month') return `${d.getFullYear()}${pad(d.getMonth() + 1)}`
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))
  return `W${monday.getFullYear()}${pad(monday.getMonth() + 1)}${pad(monday.getDate())}`
}
const QUOTA_TTL = { day: 2 * 86400, week: 8 * 86400, month: 32 * 86400 }
const quotaKey = (uid, kind, per) => `${PREFIX}:quota:${uid}:${kind}:${periodKey(per)}`

export async function quotaUsed (uid, kind, per) {
  return Number(await redis.get(quotaKey(uid, kind, per))) || 0
}

// 用掉一个免费额度，超出时退回并返回 false
export async function useQuota (uid, kind, per, limit) {
  const key = quotaKey(uid, kind, per)
  const used = await redis.incr(key)
  if (used === 1) await redis.expire(key, QUOTA_TTL[per])
  if (used > limit) {
    await redis.decr(key)
    return false
  }
  return true
}

// 合并时已用数量取两边较大的，合并不会多出免费包
export async function mergeQuota (from, to, list) {
  for (const { kind, per } of list) {
    const a = await quotaUsed(from, kind, per)
    if (a > await quotaUsed(to, kind, per)) {
      await redis.set(quotaKey(to, kind, per), String(a))
      await redis.expire(quotaKey(to, kind, per), QUOTA_TTL[per])
    }
  }
}

// ---- 卡片 ----
const cardsKey = uid => `${PREFIX}:cards:${uid}`
const seqKey = uid => `${PREFIX}:seq:${uid}`

const formatCard = c => [c.rarity, c.time, c.pack || 'base', c.famous || '', c.seq || ''].join('|')

const parseCard = v => {
  const [rarity, time, pack, famous, seq] = v.split('|')
  return { rarity: Number(rarity), time: Number(time), pack: pack || 'base', famous: famous || '', seq: Number(seq) || 0 }
}

// 序号上线前的卡按获得时间补上序号（每人只做一次）
async function ensureSeq (uid) {
  if (await redis.get(seqKey(uid)) !== null) return
  const all = await redis.hGetAll(cardsKey(uid))
  const cards = Object.entries(all || {}).map(([id, v]) => ({ id, ...parseCard(v) }))
  if (!await redis.set(`${PREFIX}:seqinit:${uid}`, '1', { NX: true, EX: 60 })) return
  cards.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id))
  let n = 0
  const data = {}
  for (const c of cards) data[c.id] = formatCard({ ...c, seq: ++n })
  if (n) await redis.hSet(cardsKey(uid), data)
  await redis.set(seqKey(uid), String(n))
}

// 返回新卡的序号
export async function addCard (uid, id, rarity, pack = 'base', famous = '') {
  await ensureSeq(uid)
  const seq = await redis.incr(seqKey(uid))
  await redis.hSet(cardsKey(uid), String(id), formatCard({ rarity, time: Date.now(), pack, famous, seq }))
  return seq
}

// 按种子取，返回 { rarity, time, pack, famous, seq }，没有时返回 null
export async function getCard (uid, id) {
  await ensureSeq(uid)
  const v = await redis.hGet(cardsKey(uid), String(id))
  return v ? parseCard(v) : null
}

// [{ id, rarity, time, pack, famous, seq }]
export async function listCards (uid) {
  await ensureSeq(uid)
  const all = await redis.hGetAll(cardsKey(uid))
  return Object.entries(all || {}).map(([id, v]) => ({ id: Number(id), ...parseCard(v) }))
}

// 玩家输入的编号：短的是序号，长的是旧版的种子编号（兼容以前记下的编号）
export async function findCard (uid, no) {
  const n = Number(no)
  if (String(no).length >= 7) {
    const c = await getCard(uid, n)
    return c && { id: n, ...c }
  }
  return (await listCards(uid)).find(c => c.seq === n) || null
}

// ---- 用户 ----
const USER_FIELDS = ['exp', 'draws', 'lv', 'p2', 'p3', 'p4', 'streak', 'best', 'night', 'early', 'signs']

export async function getUser (uid) {
  const raw = await redis.hGetAll(`${PREFIX}:user:${uid}`)
  if (!raw || !Object.keys(raw).length) return null
  const user = { sign: raw.sign || '', last: raw.last || '' }
  for (const k of USER_FIELDS) user[k] = Number(raw[k]) || 0
  return user
}

export async function saveUser (uid, user) {
  const data = { sign: user.sign || '', last: user.last || '' }
  for (const k of USER_FIELDS) data[k] = String(user[k] || 0)
  await redis.hSet(`${PREFIX}:user:${uid}`, data)
}

// ---- 卡包 ----
export async function getBag (uid) {
  const raw = await redis.hGetAll(`${PREFIX}:bag:${uid}`)
  const bag = {}
  for (const [k, v] of Object.entries(raw || {})) if (Number(v) > 0) bag[k] = Number(v)
  return bag
}

export async function addPacks (uid, list) {
  for (const k of list) await redis.hIncrBy(`${PREFIX}:bag:${uid}`, k, 1)
}

// 取出一个卡包，没有时返回 false
export async function takePack (uid, kind) {
  const left = await redis.hIncrBy(`${PREFIX}:bag:${uid}`, kind, -1)
  if (left < 0) {
    await redis.hIncrBy(`${PREFIX}:bag:${uid}`, kind, 1)
    return false
  }
  return true
}

// ---- 收藏 ----
export async function listFav (uid) {
  return new Set(await redis.sMembers(`${PREFIX}:fav:${uid}`))
}

export async function addFav (uid, id) {
  await redis.sAdd(`${PREFIX}:fav:${uid}`, String(id))
}

export async function delFav (uid, id) {
  await redis.sRem(`${PREFIX}:fav:${uid}`, String(id))
}

// ---- 成就 ----
export async function getAchieved (uid) {
  return new Set(await redis.sMembers(`${PREFIX}:ach:${uid}`))
}

export async function addAchieved (uid, ids) {
  if (ids.length) await redis.sAdd(`${PREFIX}:ach:${uid}`, ids)
}

// ---- 群排行 ----
// 在群里用过指令就记下来，顺便更新昵称
export async function trackMember (e) {
  if (!e.isGroup || !e.group_id) return
  const name = e.sender?.card || e.sender?.nickname
  await redis.sAdd(`${PREFIX}:group:${e.group_id}`, String(e.user_id))
  if (name) await redis.hSet(`${PREFIX}:names`, String(e.user_id), name)
}

export async function groupMembers (gid) {
  return redis.sMembers(`${PREFIX}:group:${gid}`)
}

export async function memberName (uid) {
  return await redis.hGet(`${PREFIX}:names`, String(uid)) || ''
}

// ---- QQBot openid 合并 ----
// 抢到合并资格返回 true（同一个 openid 只合并一次）
export async function claimMerge (openid, uin) {
  return await redis.set(`${PREFIX}:merged:${openid}`, String(uin), { NX: true }) === 'OK'
}

export async function isMerged (uid) {
  return !!await redis.get(`${PREFIX}:merged:${uid}`)
}

// 并过来的卡接着对方的序号往后编
export async function copyCards (from, to) {
  const cards = (await listCards(from)).sort((a, b) => a.time - b.time)
  await ensureSeq(to)
  for (const c of cards) {
    const seq = await redis.incr(seqKey(to))
    await redis.hSet(cardsKey(to), String(c.id), formatCard({ ...c, seq }))
  }
  return cards.length
}

export async function addFavFrom (from, to) {
  const ids = await redis.sMembers(`${PREFIX}:fav:${from}`)
  if (ids.length) await redis.sAdd(`${PREFIX}:fav:${to}`, ids)
}

export async function addAchievedFrom (from, to) {
  const ids = await redis.sMembers(`${PREFIX}:ach:${from}`)
  if (ids.length) await redis.sAdd(`${PREFIX}:ach:${to}`, ids)
}


// ---- 一包多张：逐张查看 ----
const revealKey = uid => `${PREFIX}:reveal:${uid}`

export async function setReveal (uid, data) {
  await redis.set(revealKey(uid), JSON.stringify(data), { EX: 6 * 3600 })
}

export async function getReveal (uid) {
  try {
    return JSON.parse(await redis.get(revealKey(uid)) || 'null')
  } catch {
    return null
  }
}
