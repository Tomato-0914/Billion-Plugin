// Redis 存储
// Yz:billion:cards:{用户}         hash  编号 -> 稀有度|获得时间|卡包|名人（普通人为空）
// Yz:billion:user:{用户}          hash  exp 经验、draws 开包数、lv 已发过奖励的等级、p2/p3/p4 保底计数、sign 签到日期
// Yz:billion:bag:{用户}           hash  卡包 -> 数量
// Yz:billion:ach:{用户}           set   已达成的成就
// Yz:billion:fav:{用户}           set   收藏的卡片编号
// Yz:billion:daily:{用户}:{日期}   今日已开包数
// Yz:billion:group:{群}           set   在这个群用过开包指令的人（群排行用）
// Yz:billion:names               hash  用户 -> 最近一次的昵称
// Yz:billion:merged:{openid}     QQBot 用户绑定 QQ 后，openid 下的数据已并入的 QQ 号（旧数据保留不删）
const PREFIX = 'Yz:billion'

export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
}

// ---- 每日次数 ----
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

export async function dailyUsed (uid) {
  return Number(await redis.get(`${PREFIX}:daily:${uid}:${today()}`)) || 0
}

// ---- 卡片 ----
export async function addCard (uid, id, rarity, pack = 'base', famous = '') {
  await redis.hSet(`${PREFIX}:cards:${uid}`, String(id), `${rarity}|${Date.now()}|${pack}${famous ? '|' + famous : ''}`)
}

const parseCard = v => {
  const [rarity, time, pack, famous] = v.split('|')
  return { rarity: Number(rarity), time: Number(time), pack: pack || 'base', famous: famous || '' }
}

// 返回 { rarity, time, pack, famous }，没有这张卡时返回 null
export async function getCard (uid, id) {
  const v = await redis.hGet(`${PREFIX}:cards:${uid}`, String(id))
  return v ? parseCard(v) : null
}

// [{ id, rarity, time, pack, famous }]
export async function listCards (uid) {
  const all = await redis.hGetAll(`${PREFIX}:cards:${uid}`)
  return Object.entries(all || {}).map(([id, v]) => ({ id: Number(id), ...parseCard(v) }))
}

// ---- 用户 ----
const USER_FIELDS = ['exp', 'draws', 'lv', 'p2', 'p3', 'p4']

export async function getUser (uid) {
  const raw = await redis.hGetAll(`${PREFIX}:user:${uid}`)
  if (!raw || !Object.keys(raw).length) return null
  const user = { sign: raw.sign || '' }
  for (const k of USER_FIELDS) user[k] = Number(raw[k]) || 0
  return user
}

export async function saveUser (uid, user) {
  const data = { sign: user.sign || '' }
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

export async function copyCards (from, to) {
  const all = await redis.hGetAll(`${PREFIX}:cards:${from}`)
  if (all && Object.keys(all).length) await redis.hSet(`${PREFIX}:cards:${to}`, all)
  return Object.keys(all || {}).length
}

export async function addFavFrom (from, to) {
  const ids = await redis.sMembers(`${PREFIX}:fav:${from}`)
  if (ids.length) await redis.sAdd(`${PREFIX}:fav:${to}`, ids)
}

export async function addAchievedFrom (from, to) {
  const ids = await redis.sMembers(`${PREFIX}:ach:${from}`)
  if (ids.length) await redis.sAdd(`${PREFIX}:ach:${to}`, ids)
}

// 今日已开包数取两边较大的，合并不会多出次数
export async function mergeDaily (from, to) {
  const a = await dailyUsed(from)
  const b = await dailyUsed(to)
  if (a > b) {
    const key = `${PREFIX}:daily:${to}:${today()}`
    await redis.set(key, String(a))
    await redis.expire(key, 2 * 24 * 3600)
  }
}
