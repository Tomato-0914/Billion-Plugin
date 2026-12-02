import { CN_ERAS } from './data.js'
import { talentsOf } from './talents.js'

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

  A('名人', 'fem3', '巾帼', '拥有 3 位不同的女性名人', 3, s => s.femaleFamous, ['famous']),
  A('名人', 'royal5', '帝王将相', '拥有 5 位不同的帝王', 5, s => s.royals, ['famous']),
  A('名人', 'thinker5', '百家争鸣', '拥有 5 位不同的思想家、哲学家', 5, s => s.thinkers, ['famous']),

  A('坚持', 'streak3', '三天打鱼', '连续 3 天开包', 3, s => s.best, ['triple']),
  A('坚持', 'streak7', '一周不落', '连续 7 天开包', 7, s => s.best, ['epic']),
  A('坚持', 'streak30', '月度常客', '连续 30 天开包', 30, s => s.best, ['famous']),
  A('坚持', 'streak100', '百日筑基', '连续 100 天开包', 100, s => s.best, ['famous', 'famous']),
  A('坚持', 'sign10', '签到达人', '累计签到 10 天', 10, s => s.signs, ['rare']),
  A('坚持', 'sign50', '风雨无阻', '累计签到 50 天', 50, s => s.signs, ['epic', 'epic']),
  A('坚持', 'night', '夜猫子', '凌晨 0~5 点开过包', 1, has(s => s.night > 0), ['rare']),
  A('坚持', 'early', '早起的鸟儿', '早上 5~7 点开过包', 1, has(s => s.early > 0), ['rare']),

  A('收藏', 'kinds5', '尝鲜', '开过 5 种卡包', 5, s => s.packKinds, ['triple']),
  A('收藏', 'kinds12', '卡包收藏家', '开过 12 种卡包', 12, s => s.packKinds, ['epic']),
  A('收藏', 'fav5', '心头好', '收藏 5 张卡', 5, s => s.favs, ['triple']),
  A('收藏', 'fav20', '珍藏', '收藏 20 张卡', 20, s => s.favs, ['epic']),
  A('收藏', 'talent6', '天赋异禀', '拥有一张有 6 个天赋的卡', 1, has(s => s.maxTalents >= 6), ['rare']),
  A('收藏', 'hexagon', '六边形战士', '拥有一张六项能力都在 C 以上的卡', 1, has(s => s.hexagon > 0), ['epic']),

  A('天下', 'ssr5', '五洲传说', '在 5 个地区都拥有传说以上的卡', 5, s => s.ssrRegions, ['epic']),
  A('天下', 'ssr9', '天下无双', '在全部 9 个地区都拥有传说以上的卡', 9, s => s.ssrRegions, ['famous', 'famous']),

  A('岁月', 'infant20', '摇篮曲', '拥有 20 张不到 1 岁的卡', 20, s => s.infants, ['rare']),
  A('岁月', 'bce100', '千古', '拥有 100 位公元前出生的人', 100, s => s.bce, ['epic']),
  A('岁月', 'paleo30', '石器时代', '拥有 30 位一万多年前出生的人', 30, s => s.paleo, ['rare']),
  A('岁月', 'last', '最后一刻', '抽到一位生命只剩不到 1 个月的人', 1, has(s => s.lastMonth > 0), ['epic']),
  A('岁月', 'ancient', '远古来客', '拥有一位公元前 5 万年以前出生的人', 1, has(s => s.oldest < -50000), ['rare']),
  A('岁月', 'modern', '近代来客', '拥有一位 1900 年以后出生的人', 1, has(s => s.newest >= 1900), ['rare']),
  A('岁月', 'age70', '古稀', '拥有一位活到 70 岁的人', 1, has(s => s.longest >= 70), ['rare']),
  A('岁月', 'age80', '耄耋', '拥有一位活到 80 岁的人', 1, has(s => s.longest >= 80), ['epic']),
  A('岁月', 'age90', '鲐背', '拥有一位活到 90 岁的人', 1, has(s => s.longest >= 90), ['epic', 'epic'])
]

const ROYAL = /皇帝|国王|女王|女皇|法老|苏丹|可汗|沙皇|天皇/
const THINKER = /思想家|哲学家/
const distinct = list => new Set(list).size

// people：卡册里所有人；user：用户数据；cards：卡片记录；favs：收藏数
export function collectStats (people, user, { cards = [], favs = 0 } = {}) {
  const tiers = [0, 0, 0, 0, 0]
  for (const p of people) tiers[p.rarity]++
  const famous = people.filter(p => p.famous)
  return {
    draws: user.draws,
    best: user.best || 0,
    signs: user.signs || 0,
    night: user.night || 0,
    early: user.early || 0,
    packKinds: distinct(cards.map(c => c.pack)),
    favs,
    maxTalents: Math.max(0, ...people.map(p => talentsOf(p).length)),
    hexagon: people.filter(p => p.attrs.every(a => a.p <= 0.5)).length,
    femaleFamous: distinct(famous.filter(p => p.sex === '女').map(p => p.famous)),
    royals: distinct(famous.filter(p => ROYAL.test(p.job)).map(p => p.famous)),
    thinkers: distinct(famous.filter(p => THINKER.test(p.job)).map(p => p.famous)),
    ssrRegions: distinct(people.filter(p => p.rarity >= 3).map(p => p.region)),
    infants: people.filter(p => p.age < 12).length,
    bce: people.filter(p => p.year <= 0).length,
    paleo: people.filter(p => p.year < -10000).length,
    lastMonth: people.filter(p => p.left === 0).length,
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
