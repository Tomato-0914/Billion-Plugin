import { CN_ERAS } from './data.js'

// 成就：value 从统计里取当前进度，达到 goal 即完成，reward 为奖励的卡包
const A = (group, id, name, desc, goal, value, reward) => ({ group, id, name, desc, goal, value, reward })
const has = cond => s => cond(s) ? 1 : 0

export const ACHIEVEMENTS = [
  A('开包', 'open10', '初来乍到', '开 10 包', 10, s => s.draws, ['rare']),
  A('开包', 'open50', '阅人无数', '开 50 包', 50, s => s.draws, ['rare', 'rare']),
  A('开包', 'open200', '人海拾遗', '开 200 包', 200, s => s.draws, ['epic']),
  A('开包', 'open500', '众生过客', '开 500 包', 500, s => s.draws, ['epic', 'epic']),
  A('开包', 'open1000', '千人千面', '开 1000 包', 1000, s => s.draws, ['epic', 'epic', 'epic']),

  A('稀有', 'sr1', '卓尔不群', '拥有 1 张史诗', 1, s => s.tiers[2], ['rare']),
  A('稀有', 'sr10', '群星闪耀', '拥有 10 张史诗', 10, s => s.tiers[2], ['epic']),
  A('稀有', 'ssr1', '传说之始', '拥有 1 张传说', 1, s => s.tiers[3], ['epic']),
  A('稀有', 'ssr5', '传说收藏家', '拥有 5 张传说', 5, s => s.tiers[3], ['epic', 'epic']),
  A('稀有', 'ur1', '神话降临', '拥有 1 张神话', 1, s => s.tiers[4], ['epic', 'epic']),
  A('稀有', 'ur3', '众神殿', '拥有 3 张神话', 3, s => s.tiers[4], ['epic', 'epic', 'epic']),

  A('天下', 'place20', '足迹遍布', '集齐 20 个地方的人', 20, s => s.places, ['rare']),
  A('天下', 'place40', '天涯海角', '集齐 40 个地方的人', 40, s => s.places, ['epic']),
  A('天下', 'region9', '环游世界', '集齐全部 9 个地区的人', 9, s => s.regions, ['epic']),
  A('天下', 'dyn10', '朝代更迭', '集齐 10 个中国朝代或时期', 10, s => s.dynasties, ['cn', 'rare']),
  A('天下', 'dyn24', '上下五千年', `集齐中国全部 ${CN_ERAS.length} 个时期`, CN_ERAS.length, s => s.dynasties, ['epic', 'epic']),

  A('名人', 'fam1', '名人堂', '拥有 1 位历史名人', 1, s => s.famous, ['famous']),
  A('名人', 'fam10', '群贤毕至', '拥有 10 位不同的历史名人', 10, s => s.famous, ['famous', 'famous']),
  A('名人', 'fam30', '青史留名', '拥有 30 位不同的历史名人', 30, s => s.famous, ['famous', 'famous', 'famous']),

  A('岁月', 'ancient', '远古来客', '拥有一位公元前 5 万年以前出生的人', 1, has(s => s.oldest < -50000), ['rare']),
  A('岁月', 'modern', '近代来客', '拥有一位 1900 年以后出生的人', 1, has(s => s.newest >= 1900), ['rare']),
  A('岁月', 'age70', '古稀', '拥有一位活到 70 岁的人', 1, has(s => s.longest >= 70), ['rare']),
  A('岁月', 'age80', '耄耋', '拥有一位活到 80 岁的人', 1, has(s => s.longest >= 80), ['epic']),
  A('岁月', 'age90', '鲐背', '拥有一位活到 90 岁的人', 1, has(s => s.longest >= 90), ['epic', 'epic'])
]

// people：卡册里所有人；draws：开包总数
export function collectStats (people, draws) {
  const tiers = [0, 0, 0, 0, 0]
  for (const p of people) tiers[p.rarity]++
  return {
    draws,
    total: people.length,
    tiers,
    places: new Set(people.map(p => p.place)).size,
    regions: new Set(people.map(p => p.region)).size,
    dynasties: new Set(people.filter(p => p.region === '中国').map(p => p.era)).size,
    oldest: Math.min(Infinity, ...people.map(p => p.year)),
    newest: Math.max(-Infinity, ...people.map(p => p.year)),
    longest: Math.max(0, ...people.map(p => Math.floor(p.life / 12))),
    famous: new Set(people.filter(p => p.famous).map(p => p.famous)).size
  }
}
