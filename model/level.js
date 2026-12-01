import { RARITIES } from './data.js'

export const MAX_LEVEL = 50
// 每张卡的经验
export const CARD_EXP = [1, 3, 10, 40, 150]
// 保底：连续这么多包没出过该稀有度（或更高）就必出，下标为稀有度
export const PITY = { 2: 30, 3: 100, 4: 400 }

// 普通开包抽到传说、神话时，是名人的几率
export const FAMOUS_SHARE = { 3: 0.05, 4: 0.3 }
// 名人包里出神话的几率（其余为传说）
export const FAMOUS_PACK_UR = 0.2

// lv 升到 lv+1 需要的经验
export const needExp = lv => 5 + 3 * (lv - 1)

export function levelOf (exp) {
  let lv = 1
  let rest = exp
  while (lv < MAX_LEVEL && rest >= needExp(lv)) {
    rest -= needExp(lv)
    lv++
  }
  return { lv, cur: lv < MAX_LEVEL ? rest : 0, need: lv < MAX_LEVEL ? needExp(lv) : 0, max: lv >= MAX_LEVEL }
}

// 史诗及以上的几率随等级线性提高，满级翻倍；多出来的从普通里扣，总量不变
export const levelBoost = lv => 1 + (Math.min(lv, MAX_LEVEL) - 1) / (MAX_LEVEL - 1)

export function levelWeights (lv) {
  const base = RARITIES.map(t => t.weight)
  const total = base.reduce((a, b) => a + b, 0)
  const m = levelBoost(lv)
  const w = base.map((x, i) => i >= 2 ? x * m : x)
  w[0] = total - w.slice(1).reduce((a, b) => a + b, 0)
  return w
}

// 各稀有度几率（%）
export const weightRates = w => {
  const total = w.reduce((a, b) => a + b, 0)
  return w.map(x => x / total * 100)
}
