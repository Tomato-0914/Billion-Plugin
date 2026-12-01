import { makeRng, pickWeighted } from './rng.js'

// 天赋：[名称, 关联能力, 最早年份, 最晚年份, 相关职业]
// 关联能力下标同 ATTRS：0 体魄 1 才智 2 魅力 3 胆识 4 巧手 5 气运
const T = (name, attr, from, to, jobs) => ({ name, attr, from, to, jobs })
const ALL = -Infinity
const NOW = Infinity

export const TALENTS = [
  T('耐力', 0, ALL, NOW, ['农民', '脚夫', '采集者', '矿工', '铁路工人', '车夫']),
  T('奔跑', 0, ALL, NOW, ['猎人', '猎户', '神射手', '运动员']),
  T('力气', 0, ALL, NOW, ['铁匠', '石匠', '脚夫', '矿工', '勇士', '工人']),
  T('游泳', 0, ALL, NOW, ['渔民', '渔猎者', '水手', '船夫']),
  T('攀爬', 0, ALL, NOW, ['采集者', '猎人', '探险家']),
  T('骑术', 0, -3500, NOW, ['牧民', '士兵', '将领', '勇士']),
  T('摔跤', 0, ALL, NOW, ['勇士', '士兵', '运动员']),

  T('算术', 1, -3000, NOW, ['商人', '小贩', '书吏', '小吏', '店员', '职员', '富商']),
  T('记性', 1, ALL, NOW, ['巫者', '祭司', '私塾先生', '部落智者', '学者']),
  T('读写', 1, -3200, NOW, ['书吏', '私塾先生', '学者', '教师', '记者', '职员', '小吏']),
  T('草药', 1, ALL, NOW, ['巫者', '产婆', '采集者', '医者']),
  T('医术', 1, -2500, NOW, ['医者', '医生', '护士']),
  T('观星', 1, ALL, NOW, ['祭司', '学者', '水手', '部落智者']),
  T('认路', 1, ALL, NOW, ['猎人', '船夫', '水手', '脚夫', '探险家']),
  T('机械', 1, 1750, NOW, ['工人', '工程师', '发明家', '铁路工人']),
  T('学语言', 1, ALL, NOW, ['商人', '僧侣', '记者', '探险家']),

  T('口才', 2, ALL, NOW, ['小贩', '商人', '部落首领', '名伶', '演员']),
  T('唱歌', 2, ALL, NOW, ['乐师', '名伶', '演员']),
  T('舞蹈', 2, ALL, NOW, ['名伶', '乐师', '演员']),
  T('讲故事', 2, ALL, NOW, ['私塾先生', '巫者', '乐师', '教师']),
  T('调解', 2, ALL, NOW, ['部落首领', '小吏', '地主', '僧侣']),
  T('照料', 2, ALL, NOW, ['产婆', '护士', '仆役', '佣人']),
  T('好人缘', 2, ALL, NOW, ['店员', '小贩']),

  T('狩猎', 3, ALL, NOW, ['猎人', '猎户', '狩猎首领', '渔猎者']),
  T('射箭', 3, -60000, NOW, ['猎人', '神射手', '士兵', '猎户']),
  T('刀剑', 3, -3300, NOW, ['士兵', '勇士', '将领']),
  T('统率', 3, ALL, NOW, ['将领', '部落首领', '狩猎首领']),
  T('航海', 3, -4000, NOW, ['水手', '船夫', '探险家', '渔民']),
  T('探路', 3, ALL, NOW, ['探险家', '猎人', '采集者']),
  T('驯兽', 3, -10000, NOW, ['牧民', '猎户']),

  T('打制石器', 4, ALL, -2000, ['石器匠', '猎人']),
  T('制陶', 4, -18000, NOW, ['陶匠']),
  T('编织', 4, ALL, NOW, ['织工', '纺织女工', '裁缝', '采集者']),
  T('木工', 4, ALL, NOW, ['木匠', '手艺人', '船夫']),
  T('锻造', 4, -1500, NOW, ['铁匠', '手艺人']),
  T('雕刻', 4, ALL, NOW, ['石匠', '巧匠', '岩画师']),
  T('绘画', 4, ALL, NOW, ['岩画师', '巧匠']),
  T('烹饪', 4, ALL, NOW, ['厨子', '仆役', '佣人']),
  T('酿造', 4, -7000, NOW, ['酿酒人']),
  T('耕作', 4, -9000, NOW, ['农民', '地主']),
  T('缝纫', 4, ALL, NOW, ['裁缝', '皮革匠']),
  T('乐器', 4, ALL, NOW, ['乐师']),

  T('识人', 5, ALL, NOW, ['富商', '商人', '企业家']),
  T('理财', 5, -3000, NOW, ['富商', '地主', '企业家', '商人']),
  T('生意经', 5, -3000, NOW, ['商人', '小贩', '企业家', '店员', '富商']),
  T('逢凶化吉', 5, ALL, NOW, []),
  T('寻物', 5, ALL, NOW, ['采集者', '矿工'])
]

const COUNT = [[2, 25], [3, 30], [4, 25], [5, 13], [6, 7]]
// 非招牌天赋的稀有度分布
const RANK = [[0, 75], [1, 20], [2, 4.2], [3, 0.7], [4, 0.1]]

// 一个人的天赋：[{ name, rank }]，按稀有度从高到低
// 用单独的随机序列（编号换算出的另一个种子），加天赋不会改变旧卡的其他内容
export function talentsOf (p) {
  if (p.talents) return p.talents // 名人的天赋是写好的
  const r = makeRng(p.id * 3 + 1)
  const pool = TALENTS.filter(t => p.year >= t.from && p.year <= t.to)
  const weight = t => (t.jobs.includes(p.job) ? 8 : 1) * (t.attr === p.best ? 3 : 1)
  const take = list => {
    const t = pickWeighted(r, list.map(x => [x, weight(x)]))
    pool.splice(pool.indexOf(t), 1)
    return t
  }

  const result = []
  // 招牌天赋：和最强的能力相关，稀有度等于卡的稀有度
  if (p.rarity > 0) {
    const own = pool.filter(t => t.attr === p.best)
    if (own.length) result.push({ name: take(own).name, rank: p.rarity })
  }
  // 其他天赋不超过卡的稀有度（普通卡最多稀有）
  const cap = Math.max(p.rarity, 1)
  const n = pickWeighted(r, COUNT)
  while (result.length < n && pool.length) {
    const t = take(pool)
    result.push({ name: t.name, rank: Math.min(cap, pickWeighted(r, RANK)) })
  }
  return result.sort((a, b) => b.rank - a.rank)
}
