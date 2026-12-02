import { makeRng, pickWeighted, pick } from './rng.js'
import { isBlockedName } from './blocklist.js'
import {
  BIRTH_SEGMENTS, BIRTH_CAP, DEATH_CAP, HUMANS_EVER, REGIONS, REGION_SHARES, REGION_FROM, PLACES,
  CN_ERAS, JP_ERAS, WORLD_ERAS, ANCIENT_NAME, CN_SURNAMES, CN_GIVEN, WORLD_NAMES,
  JOBS, STANDOUT_JOBS, ATTRS, RARITIES, GRADES, FAMILY_FIRST
} from './data.js'

// 段内出生按人口指数增长分布：x 为段内位置 [0,1]，返回累计比例
const segCdf = (x, ratio) => ratio === 1 ? x : (ratio ** x - 1) / (ratio - 1)
const segInv = (f, ratio) => ratio === 1 ? f : Math.log(1 + f * (ratio - 1)) / Math.log(ratio)

// 截到 BIRTH_CAP 的出生分段 [起, 止, 出生数, 人口比]
const SEGMENTS = BIRTH_SEGMENTS.map(([from, to, births, p0, p1]) => {
  const ratio = p1 / p0
  if (to <= BIRTH_CAP) return [from, to, births, ratio]
  const x = (BIRTH_CAP - from) / (to - from)
  return [from, to, births * segCdf(x, ratio), ratio, x]
}).filter(([from]) => from < BIRTH_CAP)
const TOTAL_BIRTHS = SEGMENTS.reduce((sum, s) => sum + s[2], 0)

function birthYear (r) {
  let u = r() * TOTAL_BIRTHS
  for (const [from, to, births, ratio, cut = 1] of SEGMENTS) {
    if (u < births) {
      // 截断段：只在 [0, cut] 内取
      const f = u / births * segCdf(cut, ratio)
      return Math.floor(from + segInv(f, ratio) * (to - from))
    }
    u -= births
  }
  return BIRTH_CAP
}

const findEra = (list, year) => {
  let name = list[0][1]
  for (const [from, n] of list) if (year >= from) name = n
  return name
}

// 寿命（月）：婴儿、儿童夭折率按时代给；15 岁后死亡率 = 意外与疾病（固定）+ 衰老（每 8 年翻倍，Gompertz-Makeham）
const AGING_A = 0.0006
const AGING_B = Math.LN2 / 8
function lifespanMonths (r, year) {
  const [infant, child, accident] = year < -8000
    ? [0.28, 0.25, 0.02]
    : year < 1800 ? [0.25, 0.22, 0.012] : year < 1900 ? [0.2, 0.15, 0.008] : [0.12, 0.08, 0.004]
  const u = r()
  if (u < infant) return Math.floor(r() * 12)
  if (u < infant + child) return 12 + Math.floor(r() * 14 * 12)
  // 生存函数 S(t) = exp(-λt - A/B(e^{Bt}-1))，用一个随机数二分求 S(t) = v
  const target = -Math.log(1 - r())
  const hazard = t => accident * t + AGING_A / AGING_B * (Math.exp(AGING_B * t) - 1)
  let lo = 0
  let hi = 95
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (hazard(mid) < target) lo = mid
    else hi = mid
  }
  return Math.floor((15 + lo) * 12)
}

const logUniform = (r, [lo, hi]) => Math.exp(Math.log(lo) + r() * (Math.log(hi) - Math.log(lo)))

export const gradeOf = p => GRADES.find(([, max]) => p <= max)[0]

// 比他强的人占的比例 -> 人类历史排名
export function rankText (p) {
  const n = Math.max(1, Math.round(p * HUMANS_EVER))
  if (n < 1e4) return `${n}`
  if (n < 1e8) return `${+(n / 1e4).toFixed(1)}万`
  return `${+(n / 1e8).toFixed(1)}亿`
}

// 天文纪年：0 为公元前 1 年
export function yearText (y) {
  if (y > 0) return `公元${y}年`
  const bce = 1 - y
  if (bce >= 10000) return `约公元前${+(bce / 10000).toFixed(1)}万年`
  if (bce >= 3000) return `约公元前${Math.round(bce / 100) * 100}年`
  return `公元前${bce}年`
}

export const ageText = months => {
  const y = Math.floor(months / 12)
  const m = months % 12
  if (!y) return `${m}个月`
  return m ? `${y}岁${m}个月` : `${y}岁`
}

// 撞上敏感名字就重新起一个（只有撞上时才多用随机数，其他人不受影响）
function makeName (r, region, place, year, sex) {
  let name = rawName(r, region, place, year, sex)
  for (let i = 0; i < 10 && isBlockedName(name); i++) name = rawName(r, region, place, year, sex)
  return name
}

function rawName (r, region, place, year, sex) {
  const female = sex === '女'
  const noWriting = region === 'cn' ? year < -2070 : year < -3000
  if (noWriting) return pick(r, ANCIENT_NAME.head) + pick(r, ANCIENT_NAME.tail)
  if (region === 'cn') {
    const chars = female ? CN_GIVEN.female : CN_GIVEN.male
    let given = pick(r, chars)
    if (r() > 0.35) given += pick(r, chars)
    return pickWeighted(r, CN_SURNAMES) + given
  }
  const entry = WORLD_NAMES[region]
  const lists = Array.isArray(entry) ? entry : entry.split ? (year < entry.split ? entry.early : entry.late) : entry[place]
  const given = pick(r, lists[female ? 1 : 0])
  const families = lists[2]
  const familyChance = !families.length
    ? 0
    : place === '日本' ? (year >= 1870 ? 1 : 0.1) : region === 'eu' ? (year >= 1200 ? 0.9 : 0) : 0.7
  if (r() >= familyChance) return given
  const family = pick(r, families)
  return FAMILY_FIRST.has(place) ? family + given : `${given}·${family}`
}

const N_LINES = ['平凡而真实的一生', '历史没有记下的名字', '千千万万普通人中的一个', '一生都在为生计奔忙', '他的故事只有家人记得']

// 由编号和稀有度生成一个人，结果完全由参数决定
// regions：只从这些地区里出（大洲包用），卡包的地区定义改了会让旧卡变样，只能加新包不能改旧包
// 同名用：minYear 不早于此年出生，place / sex / name 直接指定
export function generatePerson (id, rarity, { regions = null, minYear = null, place: wantPlace = null, sex: wantSex = null, name: wantName = null } = {}) {
  const r = makeRng(id)
  let year = birthYear(r)
  if (regions) while (!regions.some(k => year >= REGION_FROM[k])) year = birthYear(r)
  if (minYear !== null) while (year < minYear || (regions && !regions.some(k => year >= REGION_FROM[k]))) year = birthYear(r)
  const shares = REGION_SHARES.find(([until]) => year < until)[1]
  const allowed = k => year >= REGION_FROM[k] && (!regions || regions.includes(k))
  let region = pickWeighted(r, Object.entries(shares))
  // 那时还没有人到达，或者不在卡包范围内：在允许的地区里重抽（只有这种情况多用一次随机数，其他卡不受影响）
  if (!allowed(region)) region = pickWeighted(r, Object.entries(shares).filter(([k]) => allowed(k)))
  const picked = pickWeighted(r, PLACES[region].filter(([, , from]) => year >= from))
  const place = wantPlace && PLACES[region].some(([n]) => n === wantPlace) ? wantPlace : picked
  const era = region === 'cn'
    ? findEra(CN_ERAS, year)
    : findEra(place === '日本' ? JP_ERAS : WORLD_ERAS, year)
  const rolledSex = r() < 0.5 ? '男' : '女'
  const sex = wantSex || rolledSex
  const madeName = makeName(r, region, place, year, sex)
  const name = wantName || madeName

  // 寿命：只要已经去世的人
  let life = lifespanMonths(r, year)
  for (let i = 0; i < 30 && year + life / 12 > DEATH_CAP; i++) life = lifespanMonths(r, year)
  if (year + life / 12 > DEATH_CAP) life = (DEATH_CAP - year) * 12 - Math.floor(r() * 12)
  const age = Math.floor(r() * (life + 1))

  // 能力：p 为比他强的人所占比例，越小越强
  const tier = RARITIES[rarity]
  const attrs = ATTRS.map(() => 0.01 + r() * 0.99)
  const top = Math.floor(r() * ATTRS.length)
  if (rarity > 0) {
    attrs[top] = logUniform(r, tier.top)
    if (rarity > 1 && r() < 0.3) {
      const second = (top + 1 + Math.floor(r() * (ATTRS.length - 1))) % ATTRS.length
      attrs[second] = logUniform(r, RARITIES[rarity - 1].top)
    }
  }
  const best = attrs.indexOf(Math.min(...attrs))

  // 职业
  const jobEra = year < -8000 ? 'forager' : year < 1800 ? 'agrarian' : 'modern'
  let job
  if (life < 14 * 12) {
    job = '孩童'
    r()
  } else {
    job = pickWeighted(r, JOBS[jobEra].map(([n, w, [m, f]]) => [n, w * (sex === '男' ? m : f)]))
    if (rarity >= 2 && r() < (rarity === 4 ? 0.8 : 0.5)) job = STANDOUT_JOBS[jobEra][ATTRS[best]]
  }

  const he = sex === '女' ? '她' : '他'
  const rank = `${ATTRS[best]}在人类历史上约排第 ${rankText(attrs[best])} 名`
  const line = life < 14 * 12
    ? (rarity === 0 ? `${he}没能长大` : `${he}的${rank.replace('在', '天赋在')}，可惜没能长大`)
    : rarity === 0 ? pick(r, N_LINES).replace('他', he) : rank

  return {
    id,
    rarity,
    rarityKey: tier.key,
    rarityName: tier.name,
    name,
    sex,
    year,
    deathYear: year + Math.floor(life / 12),
    region: REGIONS[region],
    place,
    era,
    job,
    life,
    age,
    left: life - age,
    attrs: ATTRS.map((n, i) => ({ name: n, p: attrs[i], grade: gradeOf(attrs[i]) })),
    best,
    line
  }
}

// 按开包权重抽稀有度
export function rollRarity (rand = Math.random, weights = RARITIES.map(t => t.weight)) {
  return pickWeighted(rand, weights.map((w, i) => [i, w]))
}
