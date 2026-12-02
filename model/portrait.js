// 像素半身头像：24×24，按人物的地区、时代、性别、年龄、职业拼出来，同一个人永远一样
import { makeRng, pick } from './rng.js'

const N = 24

// ---- 调色 ----
const SKIN = {
  中国: ['#f2c9a0', '#e9bc91', '#f5d2ad'],
  东北亚: ['#f3cba4', '#ecc29a', '#f6d6b4'],
  南亚: ['#a8714a', '#b98257', '#93603c'],
  东南亚: ['#c98e5e', '#d39c6c', '#b97f52'],
  西亚北非: ['#d2a077', '#c48f66', '#dcae86'],
  欧洲: ['#f5d0b5', '#efc4a6', '#f8dccb'],
  非洲: ['#6e4429', '#5c3720', '#7d4f32'],
  美洲: ['#c58a5c', '#b47a4d', '#d29a6c'],
  大洋洲: ['#8a5a38', '#9b6844', '#7a4e30']
}
const HAIR = {
  dark: ['#1d1a1a', '#2a221d', '#221c1f'],
  brown: ['#4a3124', '#5b3a26', '#3c281e'],
  light: ['#c9a25a', '#a8743d', '#b5532d', '#d9b878']
}
const GRAY = ['#b9b5ae', '#d6d3ce', '#9e9a94']
const RARITY_BG = {
  N: ['#2a2e36', '#353a44'],
  R: ['#1c2f52', '#24406e'],
  SR: ['#30205a', '#41307a'],
  SSR: ['#4a3210', '#664518'],
  UR: ['#4a1d2c', '#3a2456']
}
const RARITY_TRIM = { N: '#9aa3ad', R: '#4f8ff7', SR: '#b06cf5', SSR: '#f5a524', UR: '#ff5d6c' }

// 服装：[主色, 暗色]
const CLOTH = {
  earth: [['#7a5a3a', '#5e4430'], ['#6b6b45', '#52522f'], ['#8a6a44', '#6b5034'], ['#5f6f5a', '#475444']],
  robe: [['#2f4f7a', '#233b5c'], ['#3d5c5c', '#2d4545'], ['#4a3b6b', '#372b52'], ['#2f5a4a', '#224437']],
  rich: [['#6a2a5a', '#4f1f44'], ['#7a2a2a', '#5c1f1f'], ['#2a3f7a', '#1f2f5c']],
  royal: [['#a8221f', '#7c1816'], ['#c4901c', '#94690f'], ['#5a1f7a', '#43165c']],
  armor: [['#8a8f99', '#646973']],
  monk: [['#c46a1f', '#984f14'], ['#6f6a63', '#524e49']],
  suit: [['#2b2f38', '#1d2027'], ['#3a3328', '#2a241c'], ['#283548', '#1c2534']],
  dress: [['#8a3a4a', '#6a2a38'], ['#3a5a7a', '#2a4560'], ['#5a6a3a', '#45522c']],
  white: [['#d8d4cc', '#b3aea5']]
}

// ---- 身份分类 ----
const has = (job, ...words) => words.some(w => job.includes(w))
function role (p) {
  const j = p.job
  if (has(j, '皇帝', '国王', '女王', '女皇', '法老', '苏丹', '可汗', '沙皇', '天皇', '统治者', '王后', '皇后', '贵妃', '太后', '大名', '将军')) return 'royal'
  if (has(j, '将领', '士兵', '勇士', '军事', '海军', '起义', '剑客', '武术', '革命')) return 'warrior'
  if (has(j, '僧', '祭司', '巫者', '神学')) return 'monk'
  if (has(j, '丞相', '首辅', '大臣', '官员', '小吏', '书吏', '谏臣', '使臣', '女官', '政治家', '总统')) return 'official'
  if (has(j, '商', '贩', '企业家', '店员', '地主')) return 'merchant'
  if (has(j, '学', '诗', '词人', '作家', '文', '思想', '哲', '史', '教', '先生', '科学', '医', '数学', '天文', '工程', '发明', '记者', '心理', '设计')) return 'scholar'
  if (has(j, '画', '书法', '乐', '演员', '名伶', '歌手', '作曲', '剧', '导演', '雕塑', '漫画')) return 'artist'
  return 'common'
}

// 手里的东西：按名人、职业
const FAMOUS_PROP = { 李白: 'flask', 牛顿: 'apple', 诸葛亮: 'fan', 关羽: 'glaive', 苏轼: 'brush', 达·芬奇: 'brush', 伽利略: 'scope', 哥伦布: 'compass', 郑和: 'compass', 麦哲伦: 'compass', 贝利: 'ball', 爱迪生: 'bulb', 特斯拉: 'bulb', 孔子: 'book' }
function propOf (p) {
  if (p.famous && FAMOUS_PROP[p.name]) return FAMOUS_PROP[p.name]
  const j = p.job
  if (has(j, '孩童')) return null
  if (has(j, '农', '地主', '耕')) return 'hoe'
  if (has(j, '渔')) return 'fish'
  if (has(j, '猎', '狩猎', '部落首领', '神射手')) return 'spear'
  if (has(j, '将领', '士兵', '勇士', '剑客', '军事', '武术', '起义')) return 'sword'
  if (has(j, '铁匠', '工人', '石匠', '矿工', '工匠', '石器', '木匠', '手艺人', '巧匠', '铁路')) return 'hammer'
  if (has(j, '画', '书法', '岩画')) return 'brush'
  if (has(j, '乐', '名伶', '歌手', '作曲')) return 'lute'
  if (has(j, '商', '贩', '企业家', '店员')) return 'coins'
  if (has(j, '医', '产婆', '护士')) return 'herb'
  if (has(j, '天文', '数学', '科学', '物理', '化学', '发明', '工程')) return 'compass'
  if (has(j, '诗', '词人', '作家', '文', '思想', '哲', '史', '教', '先生', '学', '书吏')) return 'book'
  if (has(j, '僧', '祭司', '巫者')) return 'staff'
  if (has(j, '酿酒')) return 'flask'
  if (has(j, '牧民')) return 'staff'
  if (has(j, '皇帝', '国王', '女王', '法老', '苏丹', '可汗', '沙皇')) return 'scepter'
  return null
}

// ---- 画布 ----
function canvas () {
  const g = Array.from({ length: N }, () => Array(N).fill(null))
  const set = (x, y, c) => { if (c && x >= 0 && x < N && y >= 0 && y < N) g[y][x] = c }
  const row = (y, x1, x2, c) => { for (let x = x1; x <= x2; x++) set(x, y, c) }
  const rect = (x1, y1, x2, y2, c) => { for (let y = y1; y <= y2; y++) row(y, x1, x2, c) }
  return { g, set, row, rect }
}

// 同一行连续同色合成一个矩形，输出 svg
function toSvg (g, px) {
  let out = ''
  for (let y = 0; y < N; y++) {
    let x = 0
    while (x < N) {
      const c = g[y][x]
      let w = 1
      while (x + w < N && g[y][x + w] === c) w++
      if (c) out += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${c}"/>`
      x += w
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges">${out}</svg>`
}

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16)
  const f = v => Math.max(0, Math.min(255, Math.round(v * k)))
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('')
}

// ---- 主函数 ----
// p：generatePerson / famousPerson 的结果；px：输出边长
export function portraitSvg (p, px = 96) {
  const seed = p.famous ? [...p.famous].reduce((a, ch) => (a * 31 + ch.codePointAt(0)) % 2 ** 40, 7) : p.id
  const r = makeRng(seed * 7 + 3)
  const { g, set, row, rect } = canvas()
  const female = p.sex === '女'
  const ageY = Math.floor(p.age / 12)
  const old = ageY >= 55
  const child = ageY < 12
  const modern = p.year >= 1850
  const east = ['中国', '东北亚'].includes(p.region)
  const kind = role(p)
  const key = p.rarityKey

  // 背景：上浅下深两段，加一圈稀有度色的边
  const [bgTop, bgBottom] = RARITY_BG[key]
  rect(0, 0, N - 1, 11, bgTop)
  rect(0, 12, N - 1, N - 1, bgBottom)
  for (let i = 0; i < 6; i++) set(Math.floor(r() * N), Math.floor(r() * 10), shade(bgTop, 1.35))

  const skin = pick(r, SKIN[p.region] || SKIN.中国)
  const skinDark = shade(skin, 0.82)
  const hairBase = p.region === '欧洲' && r() < 0.45 ? pick(r, HAIR.light) : r() < 0.3 ? pick(r, HAIR.brown) : pick(r, HAIR.dark)
  const hair = old ? pick(r, GRAY) : hairBase

  // 服装
  let group = 'earth'
  if (kind === 'royal') group = 'royal'
  else if (kind === 'warrior' && !modern) group = 'armor'
  else if (kind === 'monk') group = 'monk'
  else if (modern && kind !== 'common') group = female ? 'dress' : 'suit'
  else if (kind === 'merchant') group = 'rich'
  else if (['scholar', 'official', 'artist'].includes(kind)) group = 'robe'
  else if (modern) group = female ? 'dress' : 'suit'
  const [cloth, clothDark] = pick(r, CLOTH[group])
  const trim = RARITY_TRIM[key]

  const baby = ageY < 3
  // 身体（肩膀从第 16 行往下变宽）
  const body = [[16, 5, 18], [17, 4, 19], [18, 3, 20], [19, 2, 21], [20, 2, 21], [21, 1, 22], [22, 1, 22], [23, 1, 22]]
  if (baby) {
    // 襁褓：一团浅色布包到下巴
    const wrap = pick(r, ['#e8d8c0', '#d8e0e8', '#e8d0d0', '#d8e8d0'])
    for (const [y, a, b] of body) row(y, a + 2, b - 2, wrap)
    rect(7, 13, 16, 15, wrap)
    row(17, 7, 16, shade(wrap, 0.85))
    row(20, 6, 17, shade(wrap, 0.85))
  } else {
    for (const [y, a, b] of body) row(y, a, b, cloth)
    for (const [y, a] of body) { set(a, y, clothDark); set(N - 1 - a, y, clothDark) }
  }
  // 领口：东亚古装交领，近代西装 V 领加衬衫，其他圆领
  if (baby) {
    // 襁褓没有领口
  } else if (east && !modern) {
    for (let i = 0; i < 6; i++) { set(9 + i, 16 + i, trim); set(10 + i, 16 + i, trim) }
  } else if (group === 'suit') {
    for (let i = 0; i < 4; i++) row(16 + i, 11 - Math.max(0, 1 - i), 12 + Math.max(0, 1 - i), '#e8e4dc')
    rect(11, 17, 12, 21, trim)
  } else if (group === 'armor') {
    row(16, 6, 17, shade(cloth, 1.2))
    for (let y = 18; y <= 23; y += 2) row(y, 4, 19, clothDark)
    rect(11, 16, 12, 23, '#a8221f')
  } else {
    row(16, 9, 14, trim)
    rect(10, 16, 13, 16, skinDark)
  }
  if (group === 'royal' && !baby) { row(17, 4, 19, '#f5c84a'); set(11, 20, '#f5c84a'); set(12, 20, '#f5c84a') }

  // 脖子、头
  row(15, 10, 13, skinDark)
  const head = [[5, 9, 14], [6, 8, 15], [7, 8, 15], [8, 8, 15], [9, 8, 15], [10, 8, 15], [11, 8, 15], [12, 8, 15], [13, 9, 14], [14, 10, 13]]
  for (const [y, a, b] of head) row(y, a, b, skin)
  set(7, 9, skinDark); set(7, 10, skinDark); set(16, 9, skinDark); set(16, 10, skinDark)
  // 五官
  const eye = '#1b1716'
  set(10, 10, eye); set(13, 10, eye)
  if (child) { set(10, 9, eye); set(13, 9, eye) }
  if (!child) { row(8, 9, 10, shade(hair, 0.9)); row(8, 13, 14, shade(hair, 0.9)) }
  row(12, 11, 12, female ? '#c0505a' : shade(skin, 0.65))
  if (female || child) { set(9, 11, '#f09a9a'); set(14, 11, '#f09a9a') }
  if (old) { set(9, 11, skinDark); set(14, 11, skinDark); row(6, 10, 13, skinDark) }

  // 胡子：成年男性，按地区有不同几率
  const beardChance = { 西亚北非: 0.7, 南亚: 0.6, 欧洲: 0.45, 中国: 0.4, 东北亚: 0.3, 非洲: 0.35, 美洲: 0.15, 东南亚: 0.2, 大洋洲: 0.35 }[p.region] ?? 0.3
  if (!female && !child && ageY >= 20 && r() < beardChance) {
    const style = r()
    if (style < 0.4) { row(13, 9, 14, hair); row(14, 10, 13, hair); set(11, 12, skin); set(12, 12, skin) } // 络腮
    else if (style < 0.7) { row(11, 10, 13, hair) } // 八字胡
    else { row(14, 11, 12, hair); set(11, 15, hair); set(12, 15, hair) } // 山羊胡
  }

  // 头发
  const hairShort = () => { row(4, 9, 14, hair); row(5, 8, 15, hair); row(6, 8, 9, hair); row(6, 14, 15, hair); rect(7, 6, 7, 9, hair); rect(16, 6, 16, 9, hair) }
  const hairLong = () => { hairShort(); rect(6, 7, 7, 17, hair); rect(16, 7, 17, 17, hair); row(6, 8, 15, hair) }
  const monk = kind === 'monk' && !female && ['中国', '东北亚', '东南亚', '南亚'].includes(p.region)
  if (baby) {
    // 婴儿只有一小撮头发
    row(4, 10, 13, hair); set(12, 3, hair)
  } else if (!monk) {
    if (female) {
      hairLong()
      if (east && !modern) { rect(9, 1, 14, 3, hair); set(15, 2, '#f5c84a'); set(16, 1, '#f5c84a') } // 发髻和簪子
      else if (r() < 0.35) { rect(6, 18, 7, 20, hair); rect(16, 18, 17, 20, hair) }
    } else {
      hairShort()
      if (east && !modern && !child) { rect(10, 2, 13, 3, hair); row(3, 10, 13, trim) } // 男子发髻
      else if (p.region === '非洲' || r() < 0.15) { row(3, 9, 14, hair); row(4, 8, 15, hair) }
    }
  }

  // 帽子
  const hat = () => {
    if (kind === 'royal' && !female && p.place === '蒙古高原') {
      // 毛皮帽
      const fur = '#7a5a3a'
      rect(8, 1, 15, 4, '#a8221f'); set(11, 0, '#f5c84a'); set(12, 0, '#f5c84a')
      rect(7, 4, 16, 6, fur); row(4, 7, 16, shade(fur, 1.25))
      return
    }
    if (kind === 'royal' && !female && east && !modern && !p.job.includes('将军') && !p.job.includes('大名')) {
      // 冕旒：顶上一块平板，前面垂珠串
      const black = '#141414'
      rect(9, 2, 14, 4, black); row(1, 5, 18, black); row(2, 5, 18, shade(trim, 0.9))
      for (const x of [6, 8, 15, 17]) { set(x, 3, '#f5c84a'); set(x, 4, '#e8e2d2'); set(x, 5, '#f5c84a') }
      return
    }
    if (kind === 'royal' && !female && !p.job.includes('将军') && !p.job.includes('大名')) {
      const gold = '#f5c84a'
      rect(8, 2, 15, 4, gold)
      for (const x of [8, 11, 12, 15]) set(x, 1, gold)
      set(11, 3, trim); set(12, 3, trim)
      return
    }
    if (kind === 'royal' && female) { row(3, 9, 14, '#f5c84a'); set(11, 2, '#f5c84a'); set(12, 2, trim); return }
    if (group === 'armor' || p.job.includes('将军') || p.job.includes('大名')) {
      const steel = '#9aa0aa'
      row(2, 10, 13, steel); row(3, 9, 14, steel); rect(8, 4, 15, 6, steel); rect(7, 6, 8, 9, steel); rect(15, 6, 16, 9, steel)
      if (p.job.includes('将') || p.job.includes('大名')) { rect(11, 0, 12, 1, '#c4302b') }
      return
    }
    if (kind === 'official' && east && !modern) {
      const black = '#141414'
      rect(8, 2, 15, 5, black); row(4, 5, 7, black); row(4, 16, 18, black)
      return
    }
    if (kind === 'common' && p.region === '中国' && p.job.includes('农') && r() < 0.6) {
      const straw = '#c8a45a'
      row(2, 10, 13, straw); row(3, 8, 15, straw); row(4, 5, 18, straw); row(5, 4, 19, shade(straw, 0.8))
      return
    }
    if ((p.region === '西亚北非' || p.region === '南亚') && !modern && r() < (female ? 0.7 : 0.5)) {
      const cloth2 = female ? pick(r, ['#3a5a7a', '#7a3a3a', '#d8d4cc']) : '#e8e2d2'
      if (female) { rect(7, 3, 16, 5, cloth2); rect(6, 6, 7, 16, cloth2); rect(16, 6, 17, 16, cloth2) } else { rect(8, 2, 15, 5, cloth2); set(11, 3, trim) }
      return
    }
    if (p.region === '美洲' && p.year < 1500 && !female) {
      row(5, 8, 15, trim)
      for (const [x, c] of [[9, '#d94a3a'], [11, '#f5c84a'], [12, '#3aa86a'], [14, '#3a7ad9']]) rect(x, 1, x, 4, c)
      return
    }
    if (modern && !female && kind === 'common' && r() < 0.5) {
      const cap = pick(r, ['#3a3a3a', '#5a4a3a', '#2a3a4a'])
      rect(8, 3, 15, 5, cap); row(5, 15, 17, shade(cap, 0.7))
    }
  }
  if (!child) hat()

  // 手里的东西（右下角），小孩不拿
  const prop = child ? null : propOf(p)
  const wood = '#8a5a30'
  const metal = '#c8ccd4'
  const props = {
    hoe: () => { rect(19, 8, 19, 23, wood); rect(17, 8, 21, 9, metal) },
    spear: () => { rect(19, 6, 19, 23, wood); set(19, 3, metal); rect(18, 4, 20, 5, metal) },
    sword: () => { rect(19, 5, 19, 17, metal); row(18, 17, 21, '#f5c84a'); rect(19, 19, 19, 21, wood) },
    glaive: () => { rect(19, 3, 19, 23, wood); rect(20, 2, 21, 7, metal); set(22, 3, metal) },
    fish: () => { row(15, 18, 22, '#7ab0c8'); row(16, 17, 21, '#5a90a8'); set(23, 14, '#7ab0c8'); set(23, 17, '#5a90a8'); set(18, 15, eye) },
    hammer: () => { rect(19, 12, 19, 23, wood); rect(17, 10, 21, 12, metal) },
    brush: () => { rect(19, 10, 19, 20, wood); rect(19, 21, 19, 22, '#1d1a1a'); set(19, 23, '#1d1a1a') },
    lute: () => { rect(18, 15, 21, 20, '#b07a3a'); rect(19, 9, 20, 14, wood); set(19, 17, '#3a2a1a'); set(20, 17, '#3a2a1a') },
    coins: () => { rect(18, 17, 21, 21, '#8a6a3a'); row(16, 19, 20, '#5a4428'); set(19, 19, '#f5c84a'); set(20, 19, '#f5c84a') },
    herb: () => { rect(19, 14, 19, 22, '#4a8a3a'); set(18, 13, '#6ab04a'); set(20, 12, '#6ab04a'); set(18, 16, '#6ab04a'); set(20, 15, '#6ab04a') },
    compass: () => { rect(18, 15, 21, 18, '#f5c84a'); rect(19, 16, 20, 17, '#2a3a5a'); set(20, 16, '#e04a3a') },
    book: () => { rect(17, 16, 21, 21, '#7a2a2a'); rect(18, 17, 21, 20, '#e8e2d2'); rect(17, 16, 17, 21, '#5a1f1f') },
    staff: () => { rect(19, 6, 19, 23, wood); rect(18, 5, 20, 6, '#c8a45a') },
    scepter: () => { rect(19, 9, 19, 21, '#f5c84a'); rect(18, 7, 20, 8, trim); set(19, 6, '#f5c84a') },
    flask: () => { rect(18, 15, 21, 20, '#d8c8a0'); rect(19, 13, 20, 14, '#a08a5a'); row(17, 18, 21, '#a8221f') },
    apple: () => { rect(18, 16, 21, 19, '#d8302a'); row(15, 19, 20, '#d8302a'); set(20, 14, '#4a8a3a'); set(19, 16, '#f08a80') },
    fan: () => { row(12, 17, 22, '#e8e2d2'); row(13, 17, 22, '#d8d2c2'); row(14, 18, 21, '#e8e2d2'); row(15, 19, 20, '#c8c2b2'); rect(19, 16, 20, 21, wood) },
    scope: () => { for (let i = 0; i < 6; i++) { set(17 + i, 16 - i, '#c8a45a'); set(18 + i, 16 - i, '#a8843a') } },
    ball: () => { rect(18, 17, 21, 20, '#f0f0f0'); set(19, 18, '#1d1a1a'); set(20, 19, '#1d1a1a') },
    bulb: () => { rect(18, 13, 21, 16, '#ffe680'); rect(19, 17, 20, 19, '#9aa0aa') }
  }
  if (prop && props[prop]) props[prop]()

  return toSvg(g, px)
}
