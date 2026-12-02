import { yearText, ageText, rankText } from './person.js'
import { RARITIES } from './data.js'
import { talentsOf } from './talents.js'
import { portraitSvg, sceneSvg } from './portrait.js'
import { wishOf } from './wishes.js'
import { MAX_LEVEL, levelWeights, weightRates } from './level.js'

const dateText = time => {
  if (!time) return ''
  const d = new Date(time)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// 能力条长度：前 1% 以外占前 55%，前 1% 到 EX 按数量级占后 45%
const barWidth = p => p >= 0.01
  ? (1 - p) / 0.99 * 55
  : Math.min(100, 55 + Math.log10(0.01 / p) / 9 * 45)

// 六边形雷达图：第 i 项在 -90° + 60°·i（从正上方顺时针），坐标直接给模板里的 svg 和标签
const RADAR = { w: 516, h: 300, cx: 258, cy: 150, r: 104, label: 140 }
const corner = (i, radius) => {
  const a = (-90 + 60 * i) * Math.PI / 180
  return { x: +(RADAR.cx + radius * Math.cos(a)).toFixed(1), y: +(RADAR.cy + radius * Math.sin(a)).toFixed(1) }
}
const polygon = radii => radii.map((radius, i) => corner(i, radius)).map(({ x, y }) => `${x},${y}`).join(' ')

function radarView (attrs, bestIndex) {
  // 最小留 10%，避免很弱的项缩成一个点
  const radii = attrs.map(a => RADAR.r * (0.1 + 0.9 * barWidth(a.p) / 100))
  return {
    ...RADAR,
    grid: [0.25, 0.5, 0.75, 1].map(k => polygon(Array(6).fill(RADAR.r * k))),
    axes: attrs.map((_, i) => corner(i, RADAR.r)),
    shape: polygon(radii),
    dots: radii.map((radius, i) => ({ ...corner(i, radius), best: i === bestIndex })),
    labels: attrs.map((a, i) => ({ ...corner(i, RADAR.label), name: a.name, grade: a.grade, best: i === bestIndex }))
  }
}

export const livedText = p => {
  const y = Math.floor(p.life / 12)
  return y ? `${y}岁` : ageText(p.life)
}

// 一张卡的渲染数据
// talentLimit：最多显示几个天赋，多出来的显示 +N
// banner：卡片上方的标题（前世、同名用）；showId：是否显示编号（不进卡册的卡不显示）
export function cardView (p, { owner = '', time = 0, pack = '', talentLimit = 4, banner = '', showId = true, fav = false } = {}) {
  const talents = talentsOf(p)
  return {
    rarity: p.rarityKey,
    rarityName: p.rarityName,
    name: p.name,
    // 卡片顶部的横幅场景
    scene: sceneSvg(p, 512),
    meta: [p.era, p.place, p.sex, p.job],
    born: yearText(p.year),
    // 史前年份是约数，不写卒年
    died: p.year > -3000 ? yearText(p.deathYear) : '',
    lived: livedText(p),
    ageNow: ageText(p.age),
    left: p.left ? ageText(p.left).replace('岁', '年') : '最后时刻',
    wish: wishOf(p),
    agePos: (p.age / Math.max(1, p.life) * 100).toFixed(1),
    radar: radarView(p.attrs, p.rarity > 0 ? p.best : -1),
    talents: talents.slice(0, talentLimit).map(t => ({ name: t.name, key: RARITIES[t.rank].key })),
    moreTalents: Math.max(0, talents.length - talentLimit),
    attrs: p.attrs.map((a, i) => ({
      name: a.name,
      grade: a.grade,
      width: barWidth(a.p).toFixed(1),
      best: p.rarity > 0 && i === p.best
    })),
    line: p.line,
    id: showId ? (p.no ?? p.id) : '',
    famous: !!p.famous,
    fav,
    banner,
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
    famous: !!p.famous,
    // 名人的能力是按评级写的，没有具体排名
    rank: p.rarity > 0 && !p.famous ? `第 ${rankText(best.p)} 名` : '',
    id: p.no ?? p.id,
    portrait: portraitSvg(p, 40)
  }
}

// 1 级和满级的几率（帮助图用）
export const rarityList = () => {
  const low = weightRates(levelWeights(1))
  const high = weightRates(levelWeights(MAX_LEVEL))
  const fmt = x => +x.toPrecision(2)
  return RARITIES.map((t, i) => ({ key: t.key, name: t.name, rate: fmt(low[i]), rateMax: fmt(high[i]) }))
}

// 多包拼图里的小卡片
export function miniView (p, pack = '') {
  const best = p.attrs[p.best]
  return {
    ...rowView(p),
    portrait: portraitSvg(p, 52),
    era: `${p.era} · ${p.place}`,
    job: `${p.sex} · ${p.job}`,
    life: `享年 ${livedText(p)}`,
    bestText: p.famous ? '' : p.rarity > 0 ? `${best.name} ${best.grade} · 第 ${rankText(best.p)} 名` : '',
    bio: p.famous ? p.line : '',
    talents: talentsOf(p).slice(0, 3).map(t => ({ name: t.name, key: RARITIES[t.rank].key })),
    pack
  }
}
