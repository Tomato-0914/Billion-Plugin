import { pickWeighted } from './rng.js'
import { getConfig } from './config.js'

// 卡包。key 会存进卡片记录，已有的包不要改 key 和 regions，只能加新包
// floor：至少出这个稀有度（0 普通 1 稀有 2 史诗）
export const PACKS = {
  base: { name: '基础包' },
  cn: { name: '中国包', regions: ['cn'] },
  asia: { name: '亚洲包', regions: ['cn', 'nea', 'sa', 'sea', 'wa'] },
  europe: { name: '欧洲包', regions: ['eu'] },
  africa: { name: '非洲包', regions: ['af'] },
  americas: { name: '美洲包', regions: ['am'] },
  oceania: { name: '大洋洲包', regions: ['oc'] },
  rare: { name: '稀有包', floor: 1 },
  epic: { name: '史诗包', floor: 2 },
  // 每周免费一个，必出传说以上
  gold: { name: '黄金包', floor: 3 },
  // 每月免费一个，必出神话
  myth: { name: '神话包', floor: 4 },
  // 必出名人（传说或神话）
  famous: { name: '名人包', floor: 3, famous: true },
  // 一包 3 张
  triple: { name: '三连包' }
}

// 主题包：每天轮换一个。regions 决定生成范围，filter 决定收不收（不符合就换下一个编号再生成），每包第一张至少稀有
// key 和 regions、filter 存进卡片后就不能再改
const THEMES = [
  ['tang', '唐朝包', '只出唐朝的人', ['cn'], p => p.era === '唐'],
  ['edo', '江户包', '只出江户时代的日本人', ['nea'], p => p.place === '日本' && p.era === '江户时代'],
  ['song', '宋朝包', '只出北宋、南宋的人', ['cn'], p => p.era === '北宋' || p.era === '南宋'],
  ['egypt', '古埃及包', '只出法老时代的埃及人', ['wa'], p => p.place === '埃及' && p.year < -30],
  ['qinhan', '秦汉包', '只出秦朝和两汉的人', ['cn'], p => ['秦', '西汉', '新', '东汉'].includes(p.era)],
  ['classic', '希腊罗马包', '只出古希腊、古罗马的人', ['eu'], p => ['希腊', '意大利'].includes(p.place) && p.year >= -800 && p.year < 476],
  ['ming', '明朝包', '只出明朝的人', ['cn'], p => p.era === '明'],
  ['viking', '维京包', '只出维京时代的北欧人', ['eu'], p => p.place === '北欧' && p.year >= 700 && p.year < 1100],
  ['sanguo', '三国包', '只出三国时代的人', ['cn'], p => p.era === '三国'],
  ['renaissance', '文艺复兴包', '只出 1400~1600 年的欧洲人', ['eu'], p => p.year >= 1400 && p.year < 1600],
  ['mesoamerica', '美洲古国包', '只出阿兹特克、印加时代的人', ['am'], p => ['墨西哥', '秘鲁'].includes(p.place) && p.year >= 1200 && p.year < 1533],
  ['prehistory', '史前包', '只出一万多年前的人', null, p => p.year < -10000],
  ['modern', '近代包', '只出 1850 年以后出生的人', null, p => p.year >= 1850]
]
for (const [key, name, desc, regions, filter] of THEMES) {
  PACKS[key] = { name, desc, regions, filter, floor: 1, theme: true }
}
export const THEME_KEYS = THEMES.map(t => t[0])
export const PACK_KEYS = Object.keys(PACKS)

// 今天（或往后 offset 天）的主题包，按本地日期轮换
export function themeOfDay (offset = 0) {
  const d = new Date()
  const day = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5) + offset
  return THEME_KEYS[((day % THEME_KEYS.length) + THEME_KEYS.length) % THEME_KEYS.length]
}
export const REGION_PACKS = ['cn', 'asia', 'europe', 'africa', 'americas', 'oceania']

// 每期免费的包：基础包每天、大洲包每个每天、黄金包每周、神话包每月（数量见 config.yaml 的 allowance）
export function allowances () {
  const a = getConfig().allowance || {}
  const n = (v, d) => Math.max(0, Math.round(Number(v ?? d)) || 0)
  return [
    { kind: 'base', per: 'day', n: n(a.base, 10) },
    ...REGION_PACKS.map(kind => ({ kind, per: 'day', n: n(a.region, 1) })),
    { kind: 'gold', per: 'week', n: n(a.gold, 1) },
    { kind: 'myth', per: 'month', n: n(a.myth, 1) }
  ].filter(x => x.n > 0)
}
export const PERIOD_NAME = { day: '今日', week: '本周', month: '本月' }

// 一包几张：基础包、稀有包、史诗包、名人包 1 张；三连包 3 张；大洲包、主题包按配置（默认 3 张、5 张）
export function cardsOf (kind) {
  const pack = PACKS[kind]
  if (!pack) return 1
  if (kind === 'triple') return 3
  const c = getConfig().packCards || {}
  const n = pack.theme ? c.theme ?? 5 : REGION_PACKS.includes(kind) ? c.region ?? 3 : 1
  return Math.max(1, Math.min(10, Math.round(Number(n) || 1)))
}

// “欧洲”“欧洲包” -> europe
export function findPack (name) {
  const n = String(name).trim().replace(/包$/, '')
  return PACK_KEYS.find(k => PACKS[k].name.replace(/包$/, '') === n) || null
}

const regionPack = r => pickWeighted(r, [['cn', 2], ['asia', 2], ['europe', 2], ['africa', 1], ['americas', 1], ['oceania', 0.6]])

// 每日基础包开的时候有几率变成特殊包
export function rollDailyPack (r = Math.random) {
  const x = r()
  if (x < 0.01) return 'epic'
  if (x < 0.06) return 'rare'
  if (x < 0.11) return themeOfDay()
  if (x < 0.26) return regionPack(r)
  return 'base'
}

// 签到送的包：必得今天的主题包，有几率（默认 30%）再送一个特殊包
export function rollSignPacks (r = Math.random, extraRate = 0.3) {
  const list = [themeOfDay()]
  if (r() < extraRate) {
    const x = r()
    list.push(x < 0.07 ? 'famous' : x < 0.25 ? 'epic' : x < 0.45 ? 'triple' : x < 0.7 ? 'rare' : regionPack(r))
  }
  return list
}

// 升到 lv 级送的包：每级一个大洲包，逢 3 级加三连包，逢 5 级加稀有包，逢 10 级加史诗包和名人包
export function levelRewards (lv, r = Math.random) {
  const list = [regionPack(r)]
  if (lv % 3 === 0) list.push('triple')
  if (lv % 5 === 0) list.push('rare')
  if (lv % 10 === 0) list.push('epic', 'famous')
  return list
}

// ['rare', 'rare', 'cn'] -> 稀有包×2、中国包
export function packListText (list) {
  const count = {}
  for (const k of list) count[k] = (count[k] || 0) + 1
  return Object.entries(count).map(([k, n]) => PACKS[k].name + (n > 1 ? `×${n}` : '')).join('、')
}
