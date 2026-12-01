import { pickWeighted } from './rng.js'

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
  // 必出名人（传说或神话）
  famous: { name: '名人包', floor: 3, famous: true }
}
export const PACK_KEYS = Object.keys(PACKS)
export const REGION_PACKS = ['cn', 'asia', 'europe', 'africa', 'americas', 'oceania']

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
  if (x < 0.21) return regionPack(r)
  return 'base'
}

// 签到送的包
export function rollSignPack (r = Math.random) {
  const x = r()
  if (x < 0.02) return 'famous'
  if (x < 0.07) return 'epic'
  if (x < 0.30) return 'rare'
  return regionPack(r)
}

// 升到 lv 级送的包：每级一个大洲包，逢 5 级加稀有包，逢 10 级加史诗包和名人包
export function levelRewards (lv, r = Math.random) {
  const list = [regionPack(r)]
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
