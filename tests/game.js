// 玩法自测：node tests/game.js
import assert from 'node:assert/strict'
import { mockRedis } from './mock-redis.js'

globalThis.redis = mockRedis()
const { openPack, signIn, loadUser, personOf } = await import('../model/game.js')
const { listCards, getBag, takePack, addCard, today, saveUser } = await import('../model/store.js')
const { PACKS, findPack, rollDailyPack, REGION_PACKS } = await import('../model/packs.js')
const { tuning, CARD_EXP, levelOf, MAX_LEVEL } = await import('../model/level.js')
const PITY = tuning().pity
const { generatePerson } = await import('../model/person.js')

// 三连包、升级几率变化
const { levelRewards } = await import('../model/packs.js')
const { oddsChange } = await import('../model/level.js')
assert.ok(levelRewards(3).includes('triple') && !levelRewards(4).includes('triple'))
assert.equal(findPack('三连包'), 'triple')
assert.match(oddsChange(1, 2), /^史诗 0\.79\d*%→0\.94\d*% · 传说 .+ · 神话 .+$/)

// 愿望：同一张卡永远一样；名人有专属愿望；婴儿有婴儿的愿望
const { wishOf } = await import('../model/wishes.js')
const { famousPerson: fp } = await import('../model/famous.js')
assert.equal(wishOf(fp('杜甫', 1)), '安得广厦千万间，大庇天下寒士俱欢颜')
for (let i = 0; i < 300; i++) {
  const p = generatePerson(Math.floor(Math.random() * 2 ** 48), 0)
  assert.equal(wishOf(p), wishOf({ ...p }))
  assert.ok(wishOf(p).length > 2)
}

// 包名解析
assert.equal(findPack('稀有包'), 'rare')
assert.equal(findPack('欧洲'), 'europe')
assert.equal(findPack('大洋洲包'), 'oceania')
assert.equal(findPack('签到'), null)

// 大洲包只出该地区的人
for (const k of REGION_PACKS) {
  for (let i = 0; i < 300; i++) {
    const p = generatePerson(Math.floor(Math.random() * 2 ** 48), 0, { regions: PACKS[k].regions })
    const region = { cn: ['中国'], asia: ['中国', '东北亚', '南亚', '东南亚', '西亚北非'], europe: ['欧洲'], africa: ['非洲'], americas: ['美洲'], oceania: ['大洋洲'] }[k]
    assert.ok(region.includes(p.region), `${k} 出了 ${p.region}`)
  }
}

// 每日包变身比例
const daily = {}
for (let i = 0; i < 100000; i++) { const k = rollDailyPack(); daily[k] = (daily[k] || 0) + 1 }
console.log('每日包变身', Object.entries(daily).map(([k, n]) => `${PACKS[k].name} ${(n / 1000).toFixed(1)}%`).join('，'))

// 连开 3000 包：保底不超限，经验和卡片对得上
const uid = 'test'
const gaps = { 2: 0, 3: 0, 4: 0 }
const maxGap = { 2: 0, 3: 0, 4: 0 }
let notes = 0
for (let i = 0; i < 3000; i++) {
  const kind = i % 10 === 0 ? 'rare' : 'base'
  const r = await openPack(uid, kind)
  if (kind === 'rare') assert.ok(r.rarity >= 1, '稀有包出了普通')
  for (const t of [2, 3, 4]) {
    gaps[t] = r.rarity >= t ? 0 : gaps[t] + 1
    maxGap[t] = Math.max(maxGap[t], gaps[t])
  }
  notes += r.notes.length
}
for (const t of [2, 3, 4]) assert.ok(maxGap[t] < PITY[t], `保底 ${t} 连续 ${maxGap[t]} 包没出`)
const user = await loadUser(uid)
const cards = await listCards(uid)
assert.equal(cards.length, 3000)
assert.equal(user.draws, 3000)
assert.equal(user.exp, cards.reduce((s, c) => s + CARD_EXP[c.rarity], 0))
assert.equal(user.lv, levelOf(user.exp).lv)
const tiers = [0, 0, 0, 0, 0]
for (const c of cards) tiers[c.rarity]++
// 序号：1..3000 连续不重复
assert.deepEqual(cards.map(c => c.seq).sort((a, b) => a - b), Array.from({ length: 3000 }, (_, i) => i + 1))
// 卡片能按卡包还原
for (const c of cards.slice(0, 50)) assert.ok(personOf(c).name)
const bag = await getBag(uid)
const achieved = [...(globalThis.redis._kv.get(`Yz:billion:ach:${uid}`) || [])]
console.log(`3000 包：Lv${user.lv}${user.lv === MAX_LEVEL ? '（满级）' : ''}，经验 ${user.exp}，各稀有度 ${tiers.join('/')}`)
console.log(`最长连续未出：史诗 ${maxGap[2]}，传说 ${maxGap[3]}，神话 ${maxGap[4]}；提示 ${notes} 条`)
console.log(`成就 ${achieved.length} 个：${achieved.join(' ')}`)
console.log('获得卡包', JSON.stringify(bag))

// 取卡包
assert.equal(await takePack(uid, 'oceania'), (bag.oceania || 0) > 0)
assert.equal(await takePack('nobody', 'rare'), false)
assert.deepEqual(await getBag('nobody'), {})

// 名人包必出名人，名人卡能还原
const { FAMOUS_BY_KEY } = await import('../model/famous.js')
for (let i = 0; i < 100; i++) {
  const r = await openPack('fam', 'famous')
  assert.ok(r.person.famous && r.rarity >= 3, '名人包没出名人')
  assert.equal(FAMOUS_BY_KEY.get(r.person.famous).rarity, r.rarity)
}
for (const c of await listCards('fam')) {
  const p = personOf(c)
  assert.ok(c.famous && p.famous === c.famous && p.name === c.famous)
}
// 大洲包出的名人也在该地区
for (let i = 0; i < 300; i++) {
  const r = await openPack('eu', 'europe')
  if (r.person.famous) assert.equal(r.person.region, '欧洲')
}
const famousCards = cards.filter(c => c.famous)
console.log(`3000 包里名人 ${famousCards.length} 张：${famousCards.map(c => c.famous).join('、')}`)

// 前世：同一个名字永远同一个人
const { cleanName, nameSeed } = await import('../model/namesake.js')
assert.equal(nameSeed(cleanName('张三')), nameSeed(cleanName(' 张 三 ')))

// 签到一天一次，必得今日主题包
const { themeOfDay, THEME_KEYS } = await import('../model/packs.js')
const k1 = await signIn('s')
assert.equal(k1.theme, themeOfDay())
assert.ok(k1.packs.every(k => PACKS[k]))
assert.equal(await signIn('s'), null)
assert.equal((await loadUser('s')).sign, today())
assert.equal((await loadUser('s')).signs, 1)

// 签到送包：每天基础包 10 个、各大洲包 1 个、主题包；每周黄金包，每月神话包；签到送的神话包没开不再送
const { takeAny, packsLeft } = await import('../model/game.js')
const { periodKey } = await import('../model/store.js')
const s1 = await signIn('signer')
const bag1 = await getBag('signer')
assert.equal(bag1.base, 10)
for (const k of REGION_PACKS) assert.ok(bag1[k] >= 1, `签到没送${PACKS[k].name}`)
assert.equal(s1.gold, 1)
assert.equal(s1.myth, 1)
assert.ok(bag1.gold >= 1 && bag1.myth >= 1)
// 第二天（同一周、同一月）：每天的照送，黄金包、神话包不再送；没开的包留着
await saveUser('signer', { ...(await loadUser('signer')), sign: today(-1) })
const s2 = await signIn('signer')
assert.equal(s2.gold, 0)
assert.equal(s2.myth, 0)
assert.equal((await getBag('signer')).base, 20)
// 新的一个月：上次签到送的神话包还没开，先不送
await saveUser('signer', { ...(await loadUser('signer')), sign: today(-1), mythMonth: '190001' })
const s3 = await signIn('signer')
assert.equal(s3.myth, 0)
assert.equal(s3.mythHeld, true)
// 开掉一个神话包（任何来源都算），下次签到就能领
assert.ok(await takeAny('signer', 'myth'))
await openPack('signer', 'myth')
assert.equal((await loadUser('signer')).mythSign, 0)
await saveUser('signer', { ...(await loadUser('signer')), sign: today(-1) })
const s4 = await signIn('signer')
assert.equal(s4.myth, 1)
assert.equal((await loadUser('signer')).mythMonth, periodKey('month'))
assert.equal((await packsLeft('signer')).base.total, 40)
for (let i = 0; i < 50; i++) {
  assert.ok((await openPack('goldmyth', 'gold')).rarity >= 3, '黄金包出了传说以下')
  assert.equal((await openPack('goldmyth', 'myth')).rarity, 4, '神话包没出神话')
}

// 一包几张
const { cardsOf } = await import('../model/packs.js')
assert.equal(cardsOf('base'), 1)
assert.equal(cardsOf('famous'), 1)
assert.equal(cardsOf('triple'), 3)
assert.equal(cardsOf('europe'), 3)
assert.equal(cardsOf('tang'), 5)
// 多张的包只有第一张有稀有度下限
let low = 0
for (let i = 0; i < 200; i++) if ((await openPack('multi', 'tang', 1)).rarity === 0) low++
assert.ok(low > 100, '主题包第 2 张以后不该有稀有度下限')

// 主题包：开出来的人都符合主题，还原后也一样；第一张至少稀有
for (const k of THEME_KEYS) {
  for (let i = 0; i < 15; i++) {
    const r = await openPack('theme', k)
    assert.ok(r.rarity >= 1, `${k} 出了普通`)
    assert.ok(PACKS[k].filter(r.person), `${PACKS[k].name} 出了 ${r.person.era} ${r.person.place} ${r.person.year}`)
  }
}
for (const c of await listCards('theme')) {
  if (PACKS[c.pack]?.filter) assert.ok(PACKS[c.pack].filter(personOf(c)), '主题卡还原后不符合主题')
}
// 主题包里的名人也符合主题
for (let i = 0; i < 30; i++) {
  const r = await openPack('themeFamous', 'tang')
  if (r.person.famous) assert.equal(r.person.era, '唐')
}

// 连续开包：昨天开过算连续，隔天断开
await openPack('streak', 'base')
assert.equal((await loadUser('streak')).streak, 1)
const su = await loadUser('streak')
await saveUser('streak', { ...su, last: today(-1), streak: 4, best: 4 })
await openPack('streak', 'base')
assert.equal((await loadUser('streak')).streak, 5)
await saveUser('streak', { ...(await loadUser('streak')), last: today(-2) })
await openPack('streak', 'base')
const su2 = await loadUser('streak')
assert.equal(su2.streak, 1)
assert.equal(su2.best, 5)

// 老玩家：有卡没有用户数据时按卡补经验，不补发等级奖励
await addCard('old', 1, 4, 'base')
await addCard('old', 2, 3)
const old = await loadUser('old')
assert.equal(old.exp, CARD_EXP[4] + CARD_EXP[3])
assert.equal(old.draws, 2)
assert.equal(old.lv, levelOf(old.exp).lv)
assert.deepEqual(await getBag('old'), {})

// 序号上线前的老数据：按获得时间补序号；长编号、短序号都能找到卡
const { findCard } = await import('../model/store.js')
await redis.hSet('Yz:billion:cards:legacy', { 111111111111: '0|3000|base', 222222222222: '1|1000|rare', 333333333333: '4|2000|famous|孔子' })
const legacy = await listCards('legacy')
assert.deepEqual(Object.fromEntries(legacy.map(c => [c.id, c.seq])), { 111111111111: 3, 222222222222: 1, 333333333333: 2 })
assert.equal((await findCard('legacy', '2')).famous, '孔子')
assert.equal((await findCard('legacy', '111111111111')).seq, 3)
assert.equal(await findCard('legacy', '9'), null)
const r4 = await openPack('legacy', 'base')
assert.equal(r4.seq, 4)
assert.equal(r4.person.no, 4)

// 送卡
const G = await import('../model/gift.js')
const { findCard: fc, addFav: af } = await import('../model/store.js')
for (let i = 0; i < 3; i++) await openPack('giver', 'base')
for (let i = 0; i < 2; i++) await openPack('taker', 'base')
const g1 = await G.createGift('giver', '2', '小明')
assert.ok(g1.code && g1.code.length === 6)
assert.match((await G.createGift('giver', '3', '小明')).error, /等人领/)
assert.match((await G.claimGift('giver', g1.code)).error, /自己/)
const got1 = await G.claimGift('taker', g1.code.toLowerCase())
assert.equal(got1.seq, 3, '收到的卡应接着收卡人的编号')
assert.equal(got1.fromName, '小明')
assert.equal(await fc('giver', '2'), null, '送出去的卡还在')
const recvCard = await fc('taker', '3')
assert.equal(recvCard.from, '小明')
assert.equal(recvCard.id, g1.card.id)
assert.match((await G.claimGift('taker', g1.code)).error, /口令不对/)
// 每周各一次
assert.match((await G.createGift('giver', '3', '小明')).error, /这周已经送出/)
await openPack('giver2', 'base')
const g2 = await G.createGift('giver2', '1', '小红')
assert.match((await G.claimGift('taker', g2.code)).error, /这周已经收过/)
// 撤回
assert.equal((await G.cancelGift('giver2')).code, g2.code)
assert.equal(await G.cancelGift('giver2'), null)
assert.match((await G.claimGift('taker2', g2.code)).error, /口令不对/)
// 收藏中的卡不能送
await af('giver2', (await fc('giver2', '1')).id)
assert.match((await G.createGift('giver2', '1', '小红')).error, /收藏/)
// 两个人同时领，只有一个能拿到
await openPack('giver3', 'base')
const g3 = await G.createGift('giver3', '1', '小刚')
const both = await Promise.all([G.claimGift('r1', g3.code), G.claimGift('r2', g3.code)])
assert.equal(both.filter(r => !r.error).length, 1)
// 直接送（SnowLuma @）
await openPack('giver4', 'base')
assert.match((await G.giveDirect('giver4', '阿强', 'giver4', '1')).error, /自己/)
const d1 = await G.giveDirect('giver4', '阿强', 'r9', '1')
assert.equal(d1.seq, 1)
assert.equal((await fc('r9', '1')).from, '阿强')

// QQBot 绑定 QQ 后合并 openid 下的数据
globalThis.logger = { mark () {}, error: console.error }
const { prepare } = await import('../model/game.js')
const { isMerged } = await import('../model/store.js')
for (let i = 0; i < 5; i++) await openPack('OPENID_A', 'base')
await signIn('OPENID_A')
await openPack('123456789', 'rare')
const before = { a: await loadUser('OPENID_A'), q: await loadUser('123456789'), bag: await getBag('OPENID_A') }
// 未绑定：user_id 就是 openid，不合并
assert.equal(await prepare({ user_id: 'OPENID_A', _raw_user_id: 'OPENID_A' }), 0)
// 绑定后
assert.equal(await prepare({ user_id: '123456789', _raw_user_id: 'OPENID_A' }), 5)
const merged = await loadUser('123456789')
const mergedCards = await listCards('123456789')
assert.equal(mergedCards.length, 6)
// 并过来的卡接着往后编号
assert.deepEqual(mergedCards.map(c => c.seq).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6])
assert.equal(merged.exp, before.a.exp + before.q.exp)
assert.equal(merged.draws, 6)
const bagQ = await getBag('123456789')
for (const [k, n] of Object.entries(before.bag)) assert.ok(bagQ[k] >= n, '卡包没并过来')
assert.equal((await loadUser('123456789')).sign, today())
assert.ok(await isMerged('OPENID_A'))
// 只合并一次，旧数据保留
assert.equal(await prepare({ user_id: '123456789', _raw_user_id: 'OPENID_A' }), 0)
assert.equal((await listCards('OPENID_A')).length, 5)

console.log('\n全部通过')
