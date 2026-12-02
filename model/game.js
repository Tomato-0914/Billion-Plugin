// 开包、等级、保底、签到、成就的核心逻辑
import { generatePerson, rollRarity } from './person.js'
import { RARITIES } from './data.js'
import { newId } from './rng.js'
import { PACKS, PACK_KEYS, levelRewards, rollSignPacks, packListText, allowances } from './packs.js'
import { CARD_EXP, tuning, levelOf, levelWeights, oddsChange } from './level.js'
import { famousPool, pickFamous, famousPerson } from './famous.js'
import { ACHIEVEMENTS, collectStats } from './achieve.js'
import {
  today, addCard, listCards, getUser, saveUser, addPacks, getAchieved, addAchieved,
  trackMember, claimMerge, copyCards, addAchievedFrom, addFavFrom, mergeQuota, listFav,
  quotaUsed, useQuota, getBag, takePack
} from './store.js'

// 主题包：换编号重新生成，直到符合主题（存下来的编号以后还原出的还是这个人）
function pickId (rarity, pack) {
  const start = newId()
  if (!pack.filter) return start
  for (let k = 0; k < 5000; k++) {
    const id = (start + k) % 2 ** 48
    if (pack.filter(generatePerson(id, rarity, { regions: pack.regions }))) return id
  }
  return start
}

// 卡片记录 -> 人
// no 是玩家看到的卡片序号
export const personOf = c => ({
  ...((c.famous && famousPerson(c.famous, c.id)) || generatePerson(c.id, c.rarity, { regions: PACKS[c.pack]?.regions })),
  no: c.seq || c.id
})

export async function loadUser (uid) {
  let user = await getUser(uid)
  if (!user) {
    // 等级上线前就有卡的人：按已有卡片补经验，不补发等级奖励
    const cards = await listCards(uid)
    const exp = cards.reduce((sum, c) => sum + CARD_EXP[c.rarity], 0)
    user = { exp, draws: cards.length, lv: levelOf(exp).lv, p2: 0, p3: 0, p4: 0, sign: '', last: '', streak: 0, best: 0, night: 0, early: 0, signs: 0 }
    await saveUser(uid, user)
  }
  return user
}

// 开一张卡（卡包的扣除由调用方负责），返回 { person, id, rarity, kind, notes }
// index：这张是包里的第几张（从 0 开始），多张的包只有第一张享受稀有度下限
export async function openPack (uid, kind, index = 0) {
  const user = await loadUser(uid)
  const pack = PACKS[kind]
  const floor = index > 0 ? 0 : pack.floor || 0

  // 保底：本包算上之后连续没出过的包数
  const counts = { 2: user.p2 + 1, 3: user.p3 + 1, 4: user.p4 + 1 }
  const T = tuning()
  const pity = [4, 3, 2].find(t => counts[t] >= T.pity[t]) || 0
  const min = Math.max(floor, pity)
  let rarity
  if (pack.famous) {
    rarity = pity === 4 || Math.random() < T.famousPackMyth ? 4 : 3
  } else {
    const weights = levelWeights(levelOf(user.exp).lv).map((w, i) => i < min ? 0 : w)
    rarity = rollRarity(Math.random, weights)
  }
  // 名人：名人包必出，普通包抽到传说、神话时有一定几率；主题包只出符合主题的名人
  const share = pack.famous ? 1 : T.famousShare[rarity] || 0
  let pool = famousPool(rarity, pack.regions)
  if (pack.filter) pool = pool.filter(f => pack.filter(famousPerson(f.key, 1)))
  const famous = share && Math.random() < share ? pickFamous(Math.random, pool) : null
  const id = famous ? newId() : pickId(rarity, pack)
  const seq = await addCard(uid, id, rarity, kind, famous?.key)

  for (const t of [2, 3, 4]) user[`p${t}`] = rarity >= t ? 0 : counts[t]
  user.exp += CARD_EXP[rarity]
  user.draws++
  // 连续开包天数、半夜（0~5 点）和清晨（5~7 点）开包次数
  if (user.last !== today()) {
    user.streak = user.last === today(-1) ? user.streak + 1 : 1
    user.last = today()
    user.best = Math.max(user.best, user.streak)
  }
  const hour = new Date().getHours()
  if (hour < 5) user.night++
  else if (hour < 7) user.early++

  const notes = []
  if (famous) notes.push(`抽到了历史名人【${famous.name}】！`)
  const pityHit = pity > floor
  if (pityHit) notes.push(`触发保底：${RARITIES[pity].name}`)

  // 升级奖励
  const { lv } = levelOf(user.exp)
  const levelFrom = user.lv
  const levelPacks = []
  while (user.lv < lv) {
    user.lv++
    levelPacks.push(...levelRewards(user.lv))
  }
  if (levelPacks.length) notes.push(`升到 Lv${lv}！获得 ${packListText(levelPacks)}`, oddsChange(levelFrom, lv))
  await saveUser(uid, user)

  const done = await checkAchievements(uid, user)
  for (const a of done) notes.push(`达成成就【${a.name}】，获得 ${packListText(a.reward)}`)
  await addPacks(uid, [...levelPacks, ...done.flatMap(a => a.reward)])

  const person = { ...(famous ? famousPerson(famous.key, id) : generatePerson(id, rarity, { regions: pack.regions })), no: seq }
  // notes 给单开用；下面几项给多包汇总用
  return {
    person,
    id,
    seq,
    rarity,
    kind,
    notes,
    famous: famous?.name || '',
    pity: pityHit ? RARITIES[pity].name : '',
    level: levelPacks.length ? lv : 0,
    levelFrom,
    levelPacks,
    achieved: done.map(a => ({ name: a.name, reward: a.reward }))
  }
}

// 新达成的成就（已记录为达成，奖励由调用方发）
export async function checkAchievements (uid, user) {
  const { stats, achieved } = await achievementState(uid, user)
  const fresh = ACHIEVEMENTS.filter(a => !achieved.has(a.id) && a.value(stats) >= a.goal)
  await addAchieved(uid, fresh.map(a => a.id))
  return fresh
}

export async function achievementState (uid, user) {
  const cards = await listCards(uid)
  const people = cards.map(personOf)
  const favs = await listFav(uid)
  return { stats: collectStats(people, user, { cards, favs: favs.size }), achieved: await getAchieved(uid) }
}

// 签到：今天签过返回 null，否则返回送的卡包列表
export async function signIn (uid) {
  const user = await loadUser(uid)
  if (user.sign === today()) return null
  user.sign = today()
  user.signs++
  const packs = rollSignPacks(Math.random, tuning().signExtra)
  await saveUser(uid, user)
  await addPacks(uid, packs)
  return packs
}

// QQBot 用户绑定 QQ 后，QQBot-Plugin 会把 e.user_id 换成 QQ 号，openid 放在 e._raw_user_id。
// 绑定前用 openid 玩的数据（卡片、卡包、经验、成就、收藏），第一次用 QQ 号时并过来（只并一次，旧数据保留）
export async function mergeOpenid (e) {
  const openid = String(e._raw_user_id || '')
  const uin = String(e.user_id || '')
  if (!openid || openid === uin || !/^\d{5,12}$/.test(uin)) return 0
  const old = await getUser(openid)
  const oldCards = await listCards(openid)
  if (!old && !oldCards.length) return 0
  if (!await claimMerge(openid, uin)) return 0

  const from = await loadUser(openid)
  const to = await loadUser(uin)
  const n = await copyCards(openid, uin)
  await saveUser(uin, {
    exp: from.exp + to.exp,
    draws: from.draws + to.draws,
    // 已发过奖励的等级取较高的，合并后超出的等级下次开包时补发
    lv: Math.max(from.lv, to.lv),
    p2: Math.min(from.p2, to.p2),
    p3: Math.min(from.p3, to.p3),
    p4: Math.min(from.p4, to.p4),
    sign: [from.sign, to.sign].sort().pop(),
    // 连续天数取最近开过包的那边，次数类相加
    ...(from.last > to.last ? { last: from.last, streak: from.streak } : { last: to.last, streak: to.streak }),
    best: Math.max(from.best, to.best),
    night: from.night + to.night,
    early: from.early + to.early,
    signs: from.signs + to.signs
  })
  const bag = await getBag(openid)
  await addPacks(uin, Object.entries(bag).flatMap(([k, c]) => Array(c).fill(k)))
  await addAchievedFrom(openid, uin)
  await addFavFrom(openid, uin)
  await mergeQuota(openid, uin, allowances())
  logger.mark(`[众生图鉴] QQBot 用户 ${openid} 已绑定 ${uin}，合并 ${n} 张卡`)
  return n
}

// 每个指令开头调用：合并绑定前的数据、记录群成员
export async function prepare (e) {
  let merged = 0
  try {
    merged = await mergeOpenid(e)
  } catch (err) {
    logger.error(`[众生图鉴] 合并 QQBot 数据失败：${err.message}`)
  }
  await trackMember(e)
  return merged
}

// ---- 免费额度 + 卡包 ----
// 每种包还能开几个：{ kind: { free, bag, total, per } }
export async function packsLeft (uid) {
  const bag = await getBag(uid)
  const out = {}
  for (const k of PACK_KEYS) out[k] = { free: 0, freeTotal: 0, bag: bag[k] || 0, per: '' }
  for (const { kind, per, n } of allowances()) {
    out[kind].free = Math.max(0, n - await quotaUsed(uid, kind, per))
    out[kind].freeTotal = n
    out[kind].per = per
  }
  for (const k of PACK_KEYS) out[k].total = out[k].free + out[k].bag
  return out
}

// 取一个包：先用免费额度，再用卡包；返回 'free' / 'bag' / null。unlimited：主人调试时基础包不限
export async function takeAny (uid, kind, unlimited = false) {
  if (unlimited) return 'free'
  const a = allowances().find(x => x.kind === kind)
  if (a && await useQuota(uid, kind, a.per, a.n)) return 'free'
  if (await takePack(uid, kind)) return 'bag'
  return null
}
