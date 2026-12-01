import { yearText, ageText, rankText } from './person.js'
import { RARITIES } from './data.js'

const dateText = time => {
  if (!time) return ''
  const d = new Date(time)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// 能力条长度：前 1% 以外占前 55%，前 1% 到 EX 按数量级占后 45%
const barWidth = p => p >= 0.01
  ? (1 - p) / 0.99 * 55
  : Math.min(100, 55 + Math.log10(0.01 / p) / 9 * 45)

export const livedText = p => {
  const y = Math.floor(p.life / 12)
  return y ? `${y}岁` : ageText(p.life)
}

// 一张卡的渲染数据
export function cardView (p, { owner = '', time = 0, pack = '' } = {}) {
  return {
    rarity: p.rarityKey,
    rarityName: p.rarityName,
    name: p.name,
    seal: [...p.name][0],
    meta: [p.era, p.place, p.sex, p.job],
    born: yearText(p.year),
    // 史前年份是约数，不写卒年
    died: p.year > -3000 ? yearText(p.deathYear) : '',
    lived: livedText(p),
    ageNow: ageText(p.age),
    left: p.left ? ageText(p.left).replace('岁', '年') : '最后时刻',
    agePos: (p.age / Math.max(1, p.life) * 100).toFixed(1),
    attrs: p.attrs.map((a, i) => ({
      name: a.name,
      grade: a.grade,
      width: barWidth(a.p).toFixed(1),
      best: p.rarity > 0 && i === p.best
    })),
    line: p.line,
    id: p.id,
    pack,
    owner,
    date: dateText(time)
  }
}

// 卡册一行
export function rowView (p) {
  const best = p.attrs[p.best]
  return {
    rarity: p.rarityKey,
    rarityName: p.rarityName,
    name: p.name,
    meta: `${p.era} · ${p.place} · ${p.job}`,
    best: p.rarity > 0 ? `${best.name} ${best.grade}` : '',
    rank: p.rarity > 0 ? `第 ${rankText(best.p)} 名` : '',
    id: p.id
  }
}

export const rarityList = () => {
  const total = RARITIES.reduce((s, t) => s + t.weight, 0)
  return RARITIES.map(t => ({ key: t.key, name: t.name, rate: +(t.weight / total * 100).toFixed(2) }))
}
