import { RARITIES } from './data.js'
import { getConfig } from './config.js'

export const MAX_LEVEL = 50
// 每张卡的经验
export const CARD_EXP = [1, 3, 10, 40, 150]
// 可在 config.yaml 调整的数值（每次调用时读取，改完不用重启）
const num = (v, def, min = 0, max = Infinity) => Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : def
export function tuning () {
  const c = getConfig()
  return {
    // 保底：连续这么多包没出过该稀有度（或更高）就必出，下标为稀有度
    pity: { 2: num(c.pity?.epic, 30, 1), 3: num(c.pity?.legend, 100, 1), 4: num(c.pity?.myth, 400, 1) },
    // 普通开包抽到传说、神话时，是名人的几率
    famousShare: { 3: num(c.famousRate?.legend, 0.05, 0, 1), 4: num(c.famousRate?.myth, 0.3, 0, 1) },
    // 名人包里出神话的几率
    famousPackMyth: num(c.famousPackMyth, 0.2, 0, 1),
    signExtra: num(c.signExtraRate, 0.3, 0, 1),
    maxBatch: Math.round(num(c.maxBatch, 10, 1, 30)),
    funCooldown: num(c.funCooldown, 10, 0) * 1000
  }
}
// 前世用固定的名人几率，不受配置影响（否则改了配置，同一个名字的前世会变）
export const FAMOUS_SHARE_FIXED = { 3: 0.05, 4: 0.3 }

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

// 等级越高，稀有卡几率越高：1 级从很低起步，满级（MAX_LEVEL）达到各稀有度的基础权重
// 中间在对数空间按指数曲线插值，前期每级涨得多，越接近满级涨得越慢
export const LEVEL_START_WEIGHTS = [40000, 10000, 400, 20, 1]
const LEVEL_END_WEIGHTS = RARITIES.map(t => t.weight)
const CURVE = 0.09

// 0（1 级）到 1（满级）的进度
const levelProgress = lv => {
  const l = Math.min(Math.max(lv, 1), MAX_LEVEL)
  return (1 - Math.exp(-CURVE * (l - 1))) / (1 - Math.exp(-CURVE * (MAX_LEVEL - 1)))
}

export function levelWeights (lv) {
  const t = levelProgress(lv)
  return LEVEL_START_WEIGHTS.map((a, i) => a ** (1 - t) * LEVEL_END_WEIGHTS[i] ** t)
}

// 各稀有度几率（%）
export const weightRates = w => {
  const total = w.reduce((a, b) => a + b, 0)
  return w.map(x => x / total * 100)
}

const pctText = x => x >= 1 ? x.toFixed(2) : x >= 0.1 ? x.toFixed(3) : x.toFixed(4)

// 升级前后史诗、传说、神话的几率：史诗 0.94%→1.10% · …
export function oddsChange (from, to) {
  const a = weightRates(levelWeights(from))
  const b = weightRates(levelWeights(to))
  return [2, 3, 4].map(i => `${RARITIES[i].name} ${pctText(a[i])}%→${pctText(b[i])}%`).join(' · ')
}
