// 像素画像：按人物的地区、时代、性别、年龄、职业拼出来，同一个人永远一样
// lookOf 先算出外观，portraitSvg 画 24×24 半身头像（多包拼图用），sceneSvg 画横幅场景（卡片顶部用）
import { makeRng, pick } from './rng.js'

const N = 24 // 头像边长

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
function canvas (w = N, h = N) {
  const g = Array.from({ length: h }, () => Array(w).fill(null))
  const set = (x, y, c) => { if (c && x >= 0 && x < w && y >= 0 && y < h) g[y][x] = c }
  const row = (y, x1, x2, c) => { for (let x = x1; x <= x2; x++) set(x, y, c) }
  const rect = (x1, y1, x2, y2, c) => { for (let y = y1; y <= y2; y++) row(y, x1, x2, c) }
  return { g, w, h, set, row, rect }
}

// 同一行连续同色合成一个矩形，输出 svg
function toSvg ({ g, w, h }, pxW, pxH = pxW * h / w) {
  let out = ''
  for (let y = 0; y < h; y++) {
    let x = 0
    while (x < w) {
      const c = g[y][x]
      let n = 1
      while (x + n < w && g[y][x + n] === c) n++
      if (c) out += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${c}"/>`
      x += n
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pxW}" height="${Math.round(pxH)}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" preserveAspectRatio="none">${out}</svg>`
}

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16)
  const f = v => Math.max(0, Math.min(255, Math.round(v * k)))
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('')
}

const seedOf = p => p.famous ? [...p.famous].reduce((a, ch) => (a * 31 + ch.codePointAt(0)) % 2 ** 40, 7) : p.id
const EYE = '#1b1716'
const GOLD = '#f5c84a'

// ---- 外观 ----
export function lookOf (p) {
  const r = makeRng(seedOf(p) * 7 + 3)
  const female = p.sex === '女'
  const ageY = Math.floor(p.age / 12)
  const old = ageY >= 55
  const child = ageY < 12
  const baby = ageY < 3
  // 不到 1 岁：场景里躺在摇篮里
  const infant = p.age < 12
  const modern = p.year >= 1850
  const east = ['中国', '东北亚'].includes(p.region)
  const kind = role(p)
  const key = p.rarityKey

  const skin = pick(r, SKIN[p.region] || SKIN.中国)
  const hairBase = p.region === '欧洲' && r() < 0.45 ? pick(r, HAIR.light) : r() < 0.3 ? pick(r, HAIR.brown) : pick(r, HAIR.dark)
  const hair = old ? pick(r, GRAY) : hairBase

  let group = 'earth'
  if (kind === 'royal') group = 'royal'
  else if (kind === 'warrior' && !modern) group = 'armor'
  else if (kind === 'monk') group = 'monk'
  else if (modern && kind !== 'common') group = female ? 'dress' : 'suit'
  else if (kind === 'merchant') group = 'rich'
  else if (['scholar', 'official', 'artist'].includes(kind)) group = 'robe'
  else if (modern) group = female ? 'dress' : 'suit'
  const [cloth, clothDark] = pick(r, CLOTH[group])
  const wrap = pick(r, ['#e8d8c0', '#d8e0e8', '#e8d0d0', '#d8e8d0'])

  // 胡子：成年男性，按地区有不同几率
  const beardChance = { 西亚北非: 0.7, 南亚: 0.6, 欧洲: 0.45, 中国: 0.4, 东北亚: 0.3, 非洲: 0.35, 美洲: 0.15, 东南亚: 0.2, 大洋洲: 0.35 }[p.region] ?? 0.3
  let beard = null
  if (!female && !child && ageY >= 20 && r() < beardChance) {
    const x = r()
    beard = x < 0.4 ? 'full' : x < 0.7 ? 'mustache' : 'goatee'
  }

  // 发型
  const monk = kind === 'monk' && !female && ['中国', '东北亚', '东南亚', '南亚'].includes(p.region)
  let hairStyle
  if (baby) hairStyle = 'tuft'
  else if (monk) hairStyle = 'bald'
  else if (female) hairStyle = east && !modern ? 'bun' : r() < 0.35 ? 'braids' : 'long'
  else hairStyle = east && !modern && !child ? 'knot' : p.region === '非洲' || r() < 0.15 ? 'afro' : 'short'

  // 帽子
  const job = p.job
  const general = job.includes('将军') || job.includes('大名')
  let hat = null
  let hatColor = null
  if (!child) {
    if (kind === 'royal' && !female && p.place === '蒙古高原') hat = 'fur'
    else if (kind === 'royal' && !female && east && !modern && !general) hat = 'mianliu'
    else if (kind === 'royal' && !female && !general) hat = 'crown'
    else if (kind === 'royal' && female) hat = 'tiara'
    else if (group === 'armor' || general) hat = job.includes('将') || general ? 'plume' : 'helmet'
    else if (kind === 'official' && east && !modern) hat = 'official'
    else if (kind === 'common' && p.region === '中国' && job.includes('农') && r() < 0.6) hat = 'straw'
    else if ((p.region === '西亚北非' || p.region === '南亚') && !modern && r() < (female ? 0.7 : 0.5)) {
      hat = female ? 'scarf' : 'turban'
      hatColor = female ? pick(r, ['#3a5a7a', '#7a3a3a', '#d8d4cc']) : '#e8e2d2'
    } else if (p.region === '美洲' && p.year < 1500 && !female) hat = 'feather'
    else if (modern && !female && kind === 'common' && r() < 0.5) { hat = 'cap'; hatColor = pick(r, ['#3a3a3a', '#5a4a3a', '#2a3a4a']) }
  }

  return {
    female, ageY, old, child, baby, infant, modern, east, kind, key, group,
    skin, skinDark: shade(skin, 0.82), hair, cloth, clothDark, wrap,
    trim: RARITY_TRIM[key], beard, hairStyle, hat, hatColor,
    prop: child ? null : propOf(p)
  }
}

// ---- 半身头像 24×24 ----
export function portraitSvg (p, px = 96) {
  const L = lookOf(p)
  const c = canvas()
  const { set, row, rect } = c
  const r = makeRng(seedOf(p) * 11 + 5)
  const [bgTop, bgBottom] = RARITY_BG[L.key]
  rect(0, 0, N - 1, 11, bgTop)
  rect(0, 12, N - 1, N - 1, bgBottom)
  for (let i = 0; i < 6; i++) set(Math.floor(r() * N), Math.floor(r() * 10), shade(bgTop, 1.35))

  const { skin, skinDark, hair, cloth, clothDark, trim } = L
  const body = [[16, 5, 18], [17, 4, 19], [18, 3, 20], [19, 2, 21], [20, 2, 21], [21, 1, 22], [22, 1, 22], [23, 1, 22]]
  if (L.baby) {
    for (const [y, a, b] of body) row(y, a + 2, b - 2, L.wrap)
    rect(7, 13, 16, 15, L.wrap)
    row(17, 7, 16, shade(L.wrap, 0.85))
    row(20, 6, 17, shade(L.wrap, 0.85))
  } else {
    for (const [y, a, b] of body) row(y, a, b, cloth)
    for (const [y, a] of body) { set(a, y, clothDark); set(N - 1 - a, y, clothDark) }
    if (L.east && !L.modern) {
      for (let i = 0; i < 6; i++) { set(9 + i, 16 + i, trim); set(10 + i, 16 + i, trim) }
    } else if (L.group === 'suit') {
      for (let i = 0; i < 4; i++) row(16 + i, 11 - Math.max(0, 1 - i), 12 + Math.max(0, 1 - i), '#e8e4dc')
      rect(11, 17, 12, 21, trim)
    } else if (L.group === 'armor') {
      row(16, 6, 17, shade(cloth, 1.2))
      for (let y = 18; y <= 23; y += 2) row(y, 4, 19, clothDark)
      rect(11, 16, 12, 23, '#a8221f')
    } else {
      row(16, 9, 14, trim)
      rect(10, 16, 13, 16, skinDark)
    }
    if (L.group === 'royal') { row(17, 4, 19, GOLD); set(11, 20, GOLD); set(12, 20, GOLD) }
  }

  row(15, 10, 13, skinDark)
  const head = [[5, 9, 14], [6, 8, 15], [7, 8, 15], [8, 8, 15], [9, 8, 15], [10, 8, 15], [11, 8, 15], [12, 8, 15], [13, 9, 14], [14, 10, 13]]
  for (const [y, a, b] of head) row(y, a, b, skin)
  set(7, 9, skinDark); set(7, 10, skinDark); set(16, 9, skinDark); set(16, 10, skinDark)
  set(10, 10, EYE); set(13, 10, EYE)
  if (L.child) { set(10, 9, EYE); set(13, 9, EYE) } else { row(8, 9, 10, shade(hair, 0.9)); row(8, 13, 14, shade(hair, 0.9)) }
  row(12, 11, 12, L.female ? '#c0505a' : shade(skin, 0.65))
  if (L.female || L.child) { set(9, 11, '#f09a9a'); set(14, 11, '#f09a9a') }
  if (L.old) { set(9, 11, skinDark); set(14, 11, skinDark); row(6, 10, 13, skinDark) }

  if (L.beard === 'full') { row(13, 9, 14, hair); row(14, 10, 13, hair); set(11, 12, skin); set(12, 12, skin) }
  if (L.beard === 'mustache') row(11, 10, 13, hair)
  if (L.beard === 'goatee') { row(14, 11, 12, hair); set(11, 15, hair); set(12, 15, hair) }

  const short = () => { row(4, 9, 14, hair); row(5, 8, 15, hair); row(6, 8, 9, hair); row(6, 14, 15, hair); rect(7, 6, 7, 9, hair); rect(16, 6, 16, 9, hair) }
  const long = () => { short(); rect(6, 7, 7, 17, hair); rect(16, 7, 17, 17, hair); row(6, 8, 15, hair) }
  switch (L.hairStyle) {
    case 'tuft': row(4, 10, 13, hair); set(12, 3, hair); break
    case 'short': short(); break
    case 'afro': short(); row(3, 9, 14, hair); row(4, 8, 15, hair); break
    case 'knot': short(); rect(10, 2, 13, 3, hair); row(3, 10, 13, trim); break
    case 'long': long(); break
    case 'braids': long(); rect(6, 18, 7, 20, hair); rect(16, 18, 17, 20, hair); break
    case 'bun': long(); rect(9, 1, 14, 3, hair); set(15, 2, GOLD); set(16, 1, GOLD); break
  }

  const steel = '#9aa0aa'
  const black = '#141414'
  switch (L.hat) {
    case 'fur': rect(8, 1, 15, 4, '#a8221f'); set(11, 0, GOLD); set(12, 0, GOLD); rect(7, 4, 16, 6, '#7a5a3a'); row(4, 7, 16, '#98704a'); break
    case 'mianliu':
      rect(9, 2, 14, 4, black); row(1, 5, 18, black); row(2, 5, 18, shade(trim, 0.9))
      for (const x of [6, 8, 15, 17]) { set(x, 3, GOLD); set(x, 4, '#e8e2d2'); set(x, 5, GOLD) }
      break
    case 'crown': rect(8, 2, 15, 4, GOLD); for (const x of [8, 11, 12, 15]) set(x, 1, GOLD); set(11, 3, trim); set(12, 3, trim); break
    case 'tiara': row(3, 9, 14, GOLD); set(11, 2, GOLD); set(12, 2, trim); break
    case 'helmet':
    case 'plume':
      row(2, 10, 13, steel); row(3, 9, 14, steel); rect(8, 4, 15, 6, steel); rect(7, 6, 8, 9, steel); rect(15, 6, 16, 9, steel)
      if (L.hat === 'plume') rect(11, 0, 12, 1, '#c4302b')
      break
    case 'official': rect(8, 2, 15, 5, black); row(4, 5, 7, black); row(4, 16, 18, black); break
    case 'straw': row(2, 10, 13, '#c8a45a'); row(3, 8, 15, '#c8a45a'); row(4, 5, 18, '#c8a45a'); row(5, 4, 19, '#a0834a'); break
    case 'scarf': rect(7, 3, 16, 5, L.hatColor); rect(6, 6, 7, 16, L.hatColor); rect(16, 6, 17, 16, L.hatColor); break
    case 'turban': rect(8, 2, 15, 5, L.hatColor); set(11, 3, trim); break
    case 'feather': row(5, 8, 15, trim); for (const [x, col] of [[9, '#d94a3a'], [11, GOLD], [12, '#3aa86a'], [14, '#3a7ad9']]) rect(x, 1, x, 4, col); break
    case 'cap': rect(8, 3, 15, 5, L.hatColor); row(5, 15, 17, shade(L.hatColor, 0.7)); break
  }

  if (L.prop) drawPropBust(c, L.prop, L.trim)
  return toSvg(c, px)
}

const WOOD = '#8a5a30'
const METAL = '#c8ccd4'

// 头像右下角的道具
function drawPropBust ({ set, row, rect }, prop, trim) {
  const props = {
    hoe: () => { rect(19, 8, 19, 23, WOOD); rect(17, 8, 21, 9, METAL) },
    spear: () => { rect(19, 6, 19, 23, WOOD); set(19, 3, METAL); rect(18, 4, 20, 5, METAL) },
    sword: () => { rect(19, 5, 19, 17, METAL); row(18, 17, 21, GOLD); rect(19, 19, 19, 21, WOOD) },
    glaive: () => { rect(19, 3, 19, 23, WOOD); rect(20, 2, 21, 7, METAL); set(22, 3, METAL) },
    fish: () => { row(15, 18, 22, '#7ab0c8'); row(16, 17, 21, '#5a90a8'); set(23, 14, '#7ab0c8'); set(23, 17, '#5a90a8'); set(18, 15, EYE) },
    hammer: () => { rect(19, 12, 19, 23, WOOD); rect(17, 10, 21, 12, METAL) },
    brush: () => { rect(19, 10, 19, 20, WOOD); rect(19, 21, 19, 22, '#1d1a1a'); set(19, 23, '#1d1a1a') },
    lute: () => { rect(18, 15, 21, 20, '#b07a3a'); rect(19, 9, 20, 14, WOOD); set(19, 17, '#3a2a1a'); set(20, 17, '#3a2a1a') },
    coins: () => { rect(18, 17, 21, 21, '#8a6a3a'); row(16, 19, 20, '#5a4428'); set(19, 19, GOLD); set(20, 19, GOLD) },
    herb: () => { rect(19, 14, 19, 22, '#4a8a3a'); set(18, 13, '#6ab04a'); set(20, 12, '#6ab04a'); set(18, 16, '#6ab04a'); set(20, 15, '#6ab04a') },
    compass: () => { rect(18, 15, 21, 18, GOLD); rect(19, 16, 20, 17, '#2a3a5a'); set(20, 16, '#e04a3a') },
    book: () => { rect(17, 16, 21, 21, '#7a2a2a'); rect(18, 17, 21, 20, '#e8e2d2'); rect(17, 16, 17, 21, '#5a1f1f') },
    staff: () => { rect(19, 6, 19, 23, WOOD); rect(18, 5, 20, 6, '#c8a45a') },
    scepter: () => { rect(19, 9, 19, 21, GOLD); rect(18, 7, 20, 8, trim); set(19, 6, GOLD) },
    flask: () => { rect(18, 15, 21, 20, '#d8c8a0'); rect(19, 13, 20, 14, '#a08a5a'); row(17, 18, 21, '#a8221f') },
    apple: () => { rect(18, 16, 21, 19, '#d8302a'); row(15, 19, 20, '#d8302a'); set(20, 14, '#4a8a3a'); set(19, 16, '#f08a80') },
    fan: () => { row(12, 17, 22, '#e8e2d2'); row(13, 17, 22, '#d8d2c2'); row(14, 18, 21, '#e8e2d2'); row(15, 19, 20, '#c8c2b2'); rect(19, 16, 20, 21, WOOD) },
    scope: () => { for (let i = 0; i < 6; i++) { set(17 + i, 16 - i, '#c8a45a'); set(18 + i, 16 - i, '#a8843a') } },
    ball: () => { rect(18, 17, 21, 20, '#f0f0f0'); set(19, 18, '#1d1a1a'); set(20, 19, '#1d1a1a') },
    bulb: () => { rect(18, 13, 21, 16, '#ffe680'); rect(19, 17, 20, 19, '#9aa0aa') }
  }
  props[prop]?.()
}

// ---- 全身人物（场景里用）----
// x0：人物左边界（宽 10），gy：地面第一行
function drawFigure (c, L, x0, gy) {
  const { set, row, rect } = c
  const { skin, skinDark, hair, cloth, clothDark, trim } = L
  if (L.infant) {
    // 婴儿睡在摇篮里：木摇篮、小枕头、花被子，闭着眼睛，头顶飘着 z
    const wood = '#9a6838'
    const woodDark = '#6e4824'
    rect(x0, gy - 6, x0 + 10, gy - 3, wood)
    row(gy - 6, x0 - 1, x0 + 11, shade(wood, 1.15))
    rect(x0 - 1, gy - 9, x0, gy - 6, wood); rect(x0 + 10, gy - 8, x0 + 11, gy - 6, wood)
    row(gy - 3, x0, x0 + 10, woodDark)
    row(gy - 2, x0 + 1, x0 + 2, woodDark); row(gy - 2, x0 + 8, x0 + 9, woodDark)
    row(gy - 1, x0 - 1, x0 + 11, woodDark); set(x0 - 2, gy - 2, woodDark); set(x0 + 12, gy - 2, woodDark)
    // 被子盖到下巴，带一排小花点
    rect(x0 + 4, gy - 8, x0 + 9, gy - 6, L.wrap)
    row(gy - 8, x0 + 4, x0 + 9, shade(L.wrap, 1.08))
    for (const x of [x0 + 5, x0 + 7, x0 + 9]) set(x, gy - 7, shade(L.wrap, 0.75))
    // 枕头和头
    rect(x0 + 1, gy - 8, x0 + 3, gy - 7, '#f4f0e8')
    row(gy - 11, x0 + 2, x0 + 4, skin)
    rect(x0 + 1, gy - 10, x0 + 5, gy - 9, skin)
    row(gy - 8, x0 + 2, x0 + 4, skin)
    set(x0 + 2, gy - 10, shade(skin, 0.55)); set(x0 + 4, gy - 10, shade(skin, 0.55))
    set(x0 + 1, gy - 9, '#f09a9a'); set(x0 + 5, gy - 9, '#f09a9a')
    set(x0 + 3, gy - 12, hair); set(x0 + 4, gy - 12, hair)
    // z z
    const z = (x, y, col) => { row(y, x, x + 3, col); set(x + 2, y + 1, col); set(x + 1, y + 2, col); row(y + 3, x, x + 3, col) }
    z(x0 + 7, gy - 15, '#ffffff'); z(x0 + 12, gy - 20, '#dfe6f0')
    return
  }
  // 1~2 岁的小不点更矮
  const toddler = L.ageY < 3
  const tall = toddler ? 11 : L.child ? 13 : 17
  const hy = gy - tall
  const bodyRows = toddler ? 3 : L.child ? 4 : 6
  const by = hy + 7
  const hand = by + bodyRows - 1
  const longWear = ['robe', 'monk', 'royal', 'dress'].includes(L.group) || (L.east && !L.modern) || (L.female && !L.modern)

  // 头
  row(hy, x0 + 3, x0 + 6, skin)
  rect(x0 + 2, hy + 1, x0 + 7, hy + 4, skin)
  row(hy + 5, x0 + 3, x0 + 6, skin)
  set(x0 + 3, hy + 2, EYE); set(x0 + 6, hy + 2, EYE)
  row(hy + 4, x0 + 4, x0 + 5, L.female ? '#c0505a' : shade(skin, 0.65))
  if (L.female || L.child) { set(x0 + 2, hy + 3, '#f09a9a'); set(x0 + 7, hy + 3, '#f09a9a') }
  row(hy + 6, x0 + 4, x0 + 5, skinDark)

  // 身体
  rect(x0 + 1, by, x0 + 8, by + bodyRows - 1, cloth)
  rect(x0 + 1, by, x0 + 1, by + bodyRows - 1, clothDark); rect(x0 + 8, by, x0 + 8, by + bodyRows - 1, clothDark)
  rect(x0, by + 1, x0, hand - 1, cloth); rect(x0 + 9, by + 1, x0 + 9, hand - 1, cloth)
  set(x0, hand, skin); set(x0 + 9, hand, skin)
  const shoe = '#3a2a1a'
  if (longWear) {
    rect(x0 + 1, by + bodyRows, x0 + 8, gy - 2, cloth)
    row(gy - 2, x0 + 1, x0 + 8, clothDark)
    row(gy - 1, x0 + 2, x0 + 3, shoe); row(gy - 1, x0 + 6, x0 + 7, shoe)
  } else {
    const pants = L.group === 'armor' ? '#646973' : L.group === 'suit' ? '#1d2027' : shade(clothDark, 0.8)
    rect(x0 + 2, by + bodyRows, x0 + 3, gy - 2, pants); rect(x0 + 6, by + bodyRows, x0 + 7, gy - 2, pants)
    row(gy - 1, x0 + 2, x0 + 3, shoe); row(gy - 1, x0 + 6, x0 + 7, shoe)
  }
  // 衣服细节
  if (L.east && !L.modern) for (let i = 0; i < 4; i++) set(x0 + 3 + i, by + i, trim)
  else if (L.group === 'suit') { rect(x0 + 4, by, x0 + 5, by + 1, '#e8e4dc'); rect(x0 + 4, by + 2, x0 + 5, by + 3, trim) }
  else if (L.group === 'armor') { row(by, x0 + 1, x0 + 8, shade(cloth, 1.2)); for (let i = 0; i < bodyRows; i++) set(x0 + 2 + i, by + i, '#a8221f') }
  else row(by, x0 + 3, x0 + 6, trim)
  if (L.group === 'royal') row(by + 3, x0 + 1, x0 + 8, GOLD)
  else if (!longWear && L.group !== 'armor') row(by + bodyRows - 1, x0 + 1, x0 + 8, shade(clothDark, 0.75))

  // 胡子
  if (L.beard === 'full') { row(hy + 4, x0 + 2, x0 + 7, hair); row(hy + 5, x0 + 3, x0 + 6, hair) }
  if (L.beard === 'mustache') row(hy + 4, x0 + 3, x0 + 6, hair)
  if (L.beard === 'goatee') { row(hy + 5, x0 + 4, x0 + 5, hair); row(hy + 6, x0 + 4, x0 + 5, hair) }

  // 头发
  const short = () => { row(hy - 1, x0 + 3, x0 + 6, hair); row(hy, x0 + 2, x0 + 7, hair); set(x0 + 2, hy + 1, hair); set(x0 + 7, hy + 1, hair) }
  const long = () => { short(); rect(x0 + 1, hy, x0 + 1, hy + 7, hair); rect(x0 + 8, hy, x0 + 8, hy + 7, hair) }
  switch (L.hairStyle) {
    case 'tuft': row(hy - 1, x0 + 4, x0 + 5, hair); set(x0 + 5, hy - 2, hair); break
    case 'short': short(); break
    case 'afro': short(); row(hy - 2, x0 + 3, x0 + 6, hair); row(hy - 1, x0 + 2, x0 + 7, hair); rect(x0 + 1, hy, x0 + 1, hy + 2, hair); rect(x0 + 8, hy, x0 + 8, hy + 2, hair); break
    case 'knot': short(); rect(x0 + 4, hy - 3, x0 + 5, hy - 2, hair); break
    case 'long': long(); break
    case 'braids': long(); rect(x0 + 1, hy + 8, x0 + 1, hy + 9, hair); rect(x0 + 8, hy + 8, x0 + 8, hy + 9, hair); break
    case 'bun': long(); rect(x0 + 3, hy - 3, x0 + 6, hy - 2, hair); set(x0 + 7, hy - 3, GOLD); break
  }

  // 帽子
  const steel = '#9aa0aa'
  const black = '#141414'
  switch (L.hat) {
    case 'crown': rect(x0 + 2, hy - 2, x0 + 7, hy - 1, GOLD); set(x0 + 2, hy - 3, GOLD); set(x0 + 7, hy - 3, GOLD); set(x0 + 4, hy - 3, GOLD); set(x0 + 5, hy - 3, GOLD); set(x0 + 4, hy - 2, trim); break
    case 'tiara': row(hy - 1, x0 + 3, x0 + 6, GOLD); set(x0 + 4, hy - 2, trim); break
    case 'mianliu': rect(x0 + 3, hy - 2, x0 + 6, hy - 1, black); row(hy - 3, x0, x0 + 9, black); rect(x0 + 1, hy - 2, x0 + 1, hy, GOLD); rect(x0 + 8, hy - 2, x0 + 8, hy, GOLD); break
    case 'fur': rect(x0 + 3, hy - 3, x0 + 6, hy - 2, '#a8221f'); row(hy - 1, x0 + 1, x0 + 8, '#7a5a3a'); break
    case 'helmet':
    case 'plume':
      row(hy - 3, x0 + 3, x0 + 6, steel); row(hy - 2, x0 + 2, x0 + 7, steel); row(hy - 1, x0 + 1, x0 + 8, steel)
      rect(x0 + 1, hy, x0 + 1, hy + 2, steel); rect(x0 + 8, hy, x0 + 8, hy + 2, steel)
      if (L.hat === 'plume') rect(x0 + 4, hy - 5, x0 + 5, hy - 4, '#c4302b')
      break
    case 'official': rect(x0 + 2, hy - 3, x0 + 7, hy - 1, black); row(hy - 2, x0 - 1, x0 + 1, black); row(hy - 2, x0 + 8, x0 + 10, black); break
    case 'straw': row(hy - 3, x0 + 4, x0 + 5, '#c8a45a'); row(hy - 2, x0 + 2, x0 + 7, '#c8a45a'); row(hy - 1, x0, x0 + 9, '#a0834a'); break
    case 'scarf': rect(x0 + 1, hy - 2, x0 + 8, hy - 1, L.hatColor); rect(x0 + 1, hy, x0 + 1, hy + 7, L.hatColor); rect(x0 + 8, hy, x0 + 8, hy + 7, L.hatColor); break
    case 'turban': rect(x0 + 2, hy - 3, x0 + 7, hy - 1, L.hatColor); set(x0 + 4, hy - 2, trim); break
    case 'feather': row(hy - 1, x0 + 2, x0 + 7, trim); rect(x0 + 3, hy - 4, x0 + 3, hy - 2, '#d94a3a'); rect(x0 + 5, hy - 5, x0 + 5, hy - 2, GOLD); rect(x0 + 6, hy - 4, x0 + 6, hy - 2, '#3aa86a'); break
    case 'cap': rect(x0 + 2, hy - 2, x0 + 7, hy - 1, L.hatColor); row(hy - 1, x0 + 8, x0 + 9, shade(L.hatColor, 0.7)); break
  }

  // 右手拿的东西
  const hx = x0 + 10
  const props = {
    hoe: () => { rect(hx, hy - 2, hx, gy - 1, WOOD); rect(hx + 1, hy - 2, hx + 2, hy - 1, METAL) },
    spear: () => { rect(hx, hy - 4, hx, gy - 1, WOOD); rect(hx, hy - 6, hx, hy - 5, METAL) },
    staff: () => { rect(hx, hy - 2, hx, gy - 1, WOOD); row(hy - 3, hx - 1, hx + 1, '#c8a45a') },
    glaive: () => { rect(hx, hy - 4, hx, gy - 1, WOOD); rect(hx + 1, hy - 5, hx + 2, hy - 1, METAL) },
    sword: () => { rect(hx, hand - 8, hx, hand - 2, METAL); row(hand - 1, hx - 1, hx + 1, GOLD); set(hx, hand, WOOD) },
    scepter: () => { rect(hx, hand - 6, hx, hand, GOLD); set(hx, hand - 7, trim) },
    hammer: () => { rect(hx, hand - 3, hx, hand + 1, WOOD); rect(hx - 1, hand - 5, hx + 1, hand - 4, METAL) },
    brush: () => { rect(hx, hand - 4, hx, hand, WOOD); set(hx, hand + 1, '#1d1a1a') },
    book: () => { rect(hx, hand - 3, hx + 2, hand, '#7a2a2a'); rect(hx + 1, hand - 2, hx + 2, hand - 1, '#e8e2d2') },
    flask: () => { rect(hx, hand - 2, hx + 2, hand + 1, '#d8c8a0'); set(hx + 1, hand - 3, '#a08a5a'); row(hand - 1, hx, hx + 2, '#a8221f') },
    coins: () => { rect(hx, hand - 1, hx + 2, hand + 1, '#8a6a3a'); set(hx + 1, hand, GOLD) },
    fish: () => { row(hand, hx, hx + 3, '#7ab0c8'); row(hand + 1, hx, hx + 2, '#5a90a8') },
    herb: () => { rect(hx + 1, hand - 3, hx + 1, hand, '#4a8a3a'); set(hx, hand - 3, '#6ab04a'); set(hx + 2, hand - 2, '#6ab04a') },
    compass: () => { rect(hx, hand - 2, hx + 2, hand, GOLD); set(hx + 1, hand - 1, '#2a3a5a') },
    lute: () => { rect(hx, hand - 1, hx + 2, hand + 2, '#b07a3a'); rect(hx + 1, hand - 5, hx + 1, hand - 2, WOOD) },
    apple: () => { rect(hx, hand - 2, hx + 1, hand - 1, '#d8302a'); set(hx + 1, hand - 3, '#4a8a3a') },
    fan: () => { row(hand - 3, hx, hx + 3, '#e8e2d2'); row(hand - 2, hx, hx + 3, '#d8d2c2'); row(hand - 1, hx + 1, hx + 2, '#e8e2d2'); set(hx + 1, hand, WOOD) },
    scope: () => { for (let i = 0; i < 4; i++) set(hx + i, hand - i, '#c8a45a') },
    ball: () => { rect(hx + 1, gy - 3, hx + 2, gy - 2, '#f0f0f0'); set(hx + 1, gy - 3, '#1d1a1a') },
    bulb: () => { rect(hx, hand - 3, hx + 2, hand - 1, '#ffe680'); set(hx + 1, hand, '#9aa0aa') }
  }
  if (L.prop) props[L.prop]?.()
}

// ---- 场景 ----
const SW = 86
const SH = 34
const GY = 26

const SKY = {
  day: ['#6fb7e8', '#8fcbef', '#b4ddf3'],
  dusk: ['#4a3f7a', '#b4688a', '#f0a868'],
  night: ['#0c1230', '#131d44', '#1e2a60']
}
// 地形：远山、近丘、地面、地面暗色、地表、树、是否有雪
const BIOME = {
  green: { far: '#6f8fa8', near: '#4f8a4a', ground: '#5a9a48', dark: '#4a8040', top: '#78b85a', trees: ['round', 'round', 'pine'] },
  steppe: { far: '#8a9aa8', near: '#8aa05a', ground: '#9ab060', dark: '#80964e', top: '#b0c878', trees: [] },
  plain: { far: '#8aa0b0', near: '#6a9a4a', ground: '#7aa84e', dark: '#648a40', top: '#94c060', trees: ['round', 'palm'] },
  jungle: { far: '#3f6a5a', near: '#2f7a45', ground: '#3f8a40', dark: '#2f6a32', top: '#5aa850', trees: ['palm', 'round', 'palm'] },
  desert: { far: '#d8b070', near: '#e0be7a', ground: '#e8c88a', dark: '#d0ac6a', top: '#f0d8a0', trees: ['palm'] },
  dry: { far: '#a89070', near: '#b8a070', ground: '#c4aa78', dark: '#a89060', top: '#d4bc8a', trees: ['round', 'cactus'] },
  savanna: { far: '#a8a070', near: '#b8a850', ground: '#c8b45a', dark: '#a8984a', top: '#d8c870', trees: ['acacia'] },
  snow: { far: '#a8b8c8', near: '#d8e4ec', ground: '#e8f0f4', dark: '#c8d4dc', top: '#ffffff', trees: ['pine'], snow: true },
  mountain: { far: '#7a8898', near: '#6a8a5a', ground: '#7a9a5a', dark: '#62804a', top: '#90b070', trees: ['pine'], snow: true },
  outback: { far: '#c07a4a', near: '#c8804a', ground: '#d08a50', dark: '#b07040', top: '#e09a60', trees: ['acacia'] },
  beach: { far: '#5a9aa8', near: '#3f8a50', ground: '#e8d8a0', dark: '#d0c088', top: '#f0e4b0', trees: ['palm'] }
}

function biomeOf (p, r) {
  const place = p.place
  switch (p.region) {
    case '中国': return r() < 0.3 ? 'mountain' : 'green'
    case '东北亚': return place === '蒙古高原' ? 'steppe' : r() < 0.2 ? 'snow' : 'green'
    case '南亚': return 'plain'
    case '东南亚': return 'jungle'
    case '西亚北非': return ['埃及', '阿拉伯半岛', '马格里布', '伊拉克'].includes(place) ? 'desert' : 'dry'
    case '非洲': return 'savanna'
    case '欧洲': return ['北欧', '俄罗斯'].includes(place) && r() < 0.5 ? 'snow' : 'green'
    case '美洲': return ['秘鲁'].includes(place) ? 'mountain' : ['墨西哥', '北美'].includes(place) && r() < 0.5 ? 'dry' : ['巴西', '加勒比'].includes(place) ? 'jungle' : 'green'
    case '大洋洲': return place === '澳大利亚' ? 'outback' : 'beach'
    default: return 'green'
  }
}

function buildingOf (p, L) {
  const y = p.year
  const place = p.place
  if (y < -10000) return 'cave'
  if (place === '蒙古高原') return 'yurt'
  if (L.modern) return 'brick'
  switch (p.region) {
    case '中国':
    case '东北亚': return y < -2000 ? 'hut' : L.kind === 'monk' ? 'pagoda' : L.kind === 'royal' ? 'palace' : 'eastHouse'
    case '西亚北非': return place === '埃及' && y < 0 ? 'pyramid' : 'mudHouse'
    case '南亚': return y < -2500 ? 'hut' : 'domeHouse'
    case '欧洲': return y < 500 ? (['希腊', '意大利'].includes(place) && y > -800 ? 'temple' : 'hut') : y < 1500 ? 'castle' : 'timber'
    case '美洲': return y < 1500 ? (['墨西哥', '秘鲁'].includes(place) && y > -1000 ? 'stepPyramid' : 'hut') : 'timber'
    default: return 'hut'
  }
}

export function sceneSvg (p, pxW = 512) {
  const L = lookOf(p)
  const r = makeRng(seedOf(p) * 13 + 9)
  const c = canvas(SW, SH)
  const { set, row, rect } = c
  const tod = pick(r, ['day', 'day', 'day', 'dusk', 'night'])
  const dim = tod === 'night' ? 0.55 : tod === 'dusk' ? 0.82 : 1
  const tint = col => shade(col, dim)

  // 天空
  const sky = SKY[tod]
  rect(0, 0, SW - 1, 8, sky[0]); rect(0, 9, SW - 1, 16, sky[1]); rect(0, 17, SW - 1, GY - 1, sky[2])
  if (tod === 'night') {
    for (let i = 0; i < 22; i++) set(Math.floor(r() * SW), Math.floor(r() * 15), r() < 0.3 ? '#ffffff' : '#9aa6d8')
    const mx = 60 + Math.floor(r() * 18)
    rect(mx, 3, mx + 2, 5, '#f4f0d8'); set(mx + 3, 4, '#f4f0d8'); set(mx + 1, 2, '#f4f0d8')
  } else {
    const sx = tod === 'dusk' ? 64 + Math.floor(r() * 12) : 58 + Math.floor(r() * 20)
    const sy = tod === 'dusk' ? 15 : 3
    const sun = tod === 'dusk' ? '#ffcf70' : '#fff2a8'
    rect(sx, sy, sx + 3, sy + 3, sun); row(sy - 1, sx + 1, sx + 2, sun); row(sy + 4, sx + 1, sx + 2, sun)
    for (let i = 0; i < 2; i++) {
      const cx = Math.floor(r() * 50) + 4
      const cy = 3 + Math.floor(r() * 6)
      const cloud = tod === 'dusk' ? '#f4c8c0' : '#ffffff'
      row(cy, cx + 2, cx + 6, cloud); row(cy + 1, cx, cx + 9, cloud); row(cy + 2, cx + 1, cx + 8, shade(cloud, 0.92))
    }
  }
  // 稀有度点缀：高稀有度的天上有几点闪光
  const sparkle = { SR: ['#c48af8'], SSR: [GOLD, '#ffe7a0'], UR: ['#ff8a95', GOLD, '#8ff0c5', '#8fb8ff', '#d6a6ff'] }[L.key]
  if (sparkle) for (let i = 0; i < 6; i++) set(Math.floor(r() * SW), Math.floor(r() * 14), pick(r, sparkle))

  // 远山、近丘、地面
  const B = BIOME[biomeOf(p, r)]
  const [f1, f2, f3, f4] = [r() * 6, r() * 6, r() * 6, r() * 6]
  for (let x = 0; x < SW; x++) {
    const h = Math.round(14 + 3 * Math.sin(x * 0.12 + f1) + 2 * Math.sin(x * 0.29 + f2))
    rect(x, h, x, GY - 1, tint(B.far))
    if (B.snow && h <= 13) { set(x, h, tint('#f4f8fc')); set(x, h + 1, tint('#e4ecf4')) }
    const h2 = Math.round(21 + 1.5 * Math.sin(x * 0.17 + f3) + Math.sin(x * 0.41 + f4))
    rect(x, h2, x, GY - 1, tint(B.near))
  }
  rect(0, GY, SW - 1, SH - 1, tint(B.ground))
  row(GY, 0, SW - 1, tint(B.top))
  for (let i = 0; i < 45; i++) set(Math.floor(r() * SW), GY + 1 + Math.floor(r() * (SH - GY - 1)), tint(B.dark))

  // 职业相关的东西
  const job = p.job
  const watery = !L.child && /渔|水手|船夫|航海|探险/.test(job)
  if (watery) {
    rect(48, GY, SW - 1, SH - 1, tint('#3a78a8'))
    for (let i = 0; i < 16; i++) set(48 + Math.floor(r() * (SW - 48)), GY + 1 + Math.floor(r() * 7), tint('#6aa8d0'))
    row(GY, 58, 72, tint(WOOD)); row(GY + 1, 59, 71, tint('#6a4424'))
    rect(65, GY - 11, 65, GY - 1, tint(WOOD)); rect(66, GY - 10, 71, GY - 3, tint('#ece8e0'))
  } else {
    drawBuilding(c, buildingOf(p, L), 60, GY, tint, tod === 'night', L.trim, /工人|矿工|铁路/.test(job))
  }
  if (!L.child) {
    if (/农|地主/.test(job)) {
      for (const y of [GY + 2, GY + 4, GY + 6]) for (let x = 31; x <= 47; x += 2) { set(x, y, tint('#3f7a2a')); set(x, y - 1, tint('#6ab04a')) }
    } else if (job.includes('牧民')) {
      for (const sx of [33, 41]) { rect(sx, GY - 3, sx + 3, GY - 2, tint('#f0ece4')); set(sx + 4, GY - 3, '#3a3a3a'); set(sx, GY - 1, '#3a3a3a'); set(sx + 3, GY - 1, '#3a3a3a') }
    } else if (L.kind === 'merchant') {
      rect(33, GY - 7, 33, GY - 1, tint(WOOD)); rect(45, GY - 7, 45, GY - 1, tint(WOOD))
      for (let x = 32; x <= 46; x++) set(x, GY - 8, (x % 2 ? '#c4302b' : '#f0ece4'))
      row(GY - 3, 33, 45, tint(WOOD))
      for (let x = 35; x <= 43; x += 2) set(x, GY - 4, pick(r, ['#d8302a', GOLD, '#6ab04a', '#e8a040']))
    } else if (L.kind === 'warrior') {
      rect(38, GY - 15, 38, GY - 1, tint('#5a4a3a')); rect(39, GY - 15, 44, GY - 11, L.trim); set(41, GY - 13, '#f0ece4')
    } else if (/铁匠|工匠|手艺人/.test(job)) {
      row(GY - 3, 35, 40, '#3a3a40'); rect(36, GY - 2, 38, GY - 1, '#3a3a40'); set(37, GY - 5, GOLD); set(39, GY - 6, '#ffd870')
    } else if (p.year < -8000) {
      row(GY - 1, 36, 40, tint(WOOD)); rect(37, GY - 3, 39, GY - 2, '#e8702a'); set(38, GY - 4, '#ffd870'); set(37, GY - 5, '#ffb040')
    }
  }

  // 树
  const kinds = B.trees
  if (kinds.length) {
    drawTree(c, pick(r, kinds), 3 + Math.floor(r() * 5), GY, tint, B.snow)
    if (!watery && !/农|牧民/.test(job) && L.kind !== 'merchant' && L.kind !== 'warrior') drawTree(c, pick(r, kinds), 44 + Math.floor(r() * 6), GY, tint, B.snow)
  }

  drawFigure(c, L, 18, GY)
  return toSvg(c, pxW)
}

function drawTree ({ set, row, rect }, kind, x, gy, tint, snow) {
  const leaf = tint('#3f8a3a')
  const leafDark = tint('#2f6a2a')
  const trunk = tint('#6a4a2a')
  switch (kind) {
    case 'round': rect(x + 2, gy - 4, x + 2, gy - 1, trunk); rect(x, gy - 8, x + 4, gy - 5, leaf); row(gy - 9, x + 1, x + 3, leaf); row(gy - 5, x, x + 4, leafDark); break
    case 'pine':
      rect(x + 2, gy - 2, x + 2, gy - 1, trunk)
      for (let i = 0; i < 4; i++) { row(gy - 3 - i * 2, x + i * 0.5 | 0, x + 4 - (i * 0.5 | 0), leafDark); row(gy - 4 - i * 2, x + 1, x + 3, leaf) }
      set(x + 2, gy - 11, leaf)
      if (snow) { set(x + 2, gy - 11, '#ffffff'); row(gy - 9, x + 1, x + 3, tint('#f4f8fc')) }
      break
    case 'palm': rect(x + 2, gy - 9, x + 2, gy - 1, tint('#8a6a44')); row(gy - 10, x, x + 4, leaf); set(x - 1, gy - 9, leaf); set(x + 5, gy - 9, leaf); set(x + 1, gy - 11, leafDark); set(x + 3, gy - 11, leafDark); break
    case 'acacia': rect(x + 3, gy - 6, x + 3, gy - 1, trunk); row(gy - 7, x, x + 6, leafDark); row(gy - 8, x + 1, x + 5, leaf); break
    case 'cactus': rect(x + 2, gy - 6, x + 2, gy - 1, tint('#3a8a4a')); rect(x + 1, gy - 5, x + 1, gy - 4, tint('#3a8a4a')); rect(x + 3, gy - 4, x + 3, gy - 3, tint('#3a8a4a')); break
  }
}

function drawBuilding ({ set, row, rect }, kind, bx, gy, tint, night, trim, smoke) {
  const win = night ? '#ffd870' : tint('#6a90b0')
  const door = tint('#4a3020')
  switch (kind) {
    case 'eastHouse':
    case 'palace': {
      // 宫殿：红墙金瓦
      const palace = kind === 'palace'
      rect(bx + 1, gy - 6, bx + 16, gy - 1, tint(palace ? '#b8322a' : '#d8ccb0'))
      rect(bx + 2, gy - 6, bx + 2, gy - 1, tint('#a8322a')); rect(bx + 15, gy - 6, bx + 15, gy - 1, tint('#a8322a'))
      rect(bx + 7, gy - 4, bx + 10, gy - 1, door); rect(bx + 4, gy - 4, bx + 5, gy - 3, win); rect(bx + 12, gy - 4, bx + 13, gy - 3, win)
      const roof = tint(palace ? '#d8a830' : '#3a4048')
      row(gy - 7, bx - 1, bx + 18, roof); row(gy - 8, bx, bx + 17, roof); row(gy - 9, bx + 2, bx + 15, roof); row(gy - 10, bx + 4, bx + 13, roof)
      set(bx - 2, gy - 8, roof); set(bx + 19, gy - 8, roof); row(gy - 11, bx + 5, bx + 12, tint(palace ? '#b88a20' : '#2a3038')); set(bx + 4, gy - 12, roof); set(bx + 13, gy - 12, roof)
      if (palace) row(gy - 1, bx - 2, bx + 19, tint('#e8e2d2'))
      break
    }
    case 'pagoda': {
      const wall = tint('#b0402a')
      const roof = tint('#3a4048')
      rect(bx + 3, gy - 5, bx + 14, gy - 1, wall); rect(bx + 7, gy - 4, bx + 10, gy - 1, door)
      row(gy - 6, bx, bx + 17, roof); row(gy - 7, bx + 2, bx + 15, roof)
      rect(bx + 5, gy - 10, bx + 12, gy - 8, wall); set(bx + 8, gy - 9, win)
      row(gy - 11, bx + 2, bx + 15, roof); row(gy - 12, bx + 4, bx + 13, roof)
      rect(bx + 6, gy - 15, bx + 11, gy - 13, wall)
      row(gy - 16, bx + 4, bx + 13, roof); row(gy - 17, bx + 6, bx + 11, roof)
      rect(bx + 8, gy - 20, bx + 9, gy - 18, GOLD)
      break
    }
    case 'mudHouse':
    case 'domeHouse': {
      rect(bx, gy - 8, bx + 14, gy - 1, tint('#c8a070')); row(gy - 8, bx - 1, bx + 15, tint('#a88050'))
      rect(bx + 6, gy - 4, bx + 8, gy - 1, door); rect(bx + 2, gy - 6, bx + 3, gy - 5, win); rect(bx + 11, gy - 6, bx + 12, gy - 5, win)
      if (kind === 'domeHouse') { row(gy - 9, bx + 4, bx + 10, tint('#e8e0d0')); row(gy - 10, bx + 5, bx + 9, tint('#e8e0d0')); row(gy - 11, bx + 6, bx + 8, tint('#e8e0d0')); set(bx + 7, gy - 12, GOLD) }
      break
    }
    case 'pyramid':
      for (let i = 0; i < 12; i++) { row(gy - 1 - i, bx + i, bx + 12, tint('#e8cc8a')); row(gy - 1 - i, bx + 13, bx + 24 - i, tint('#c8a868')) }
      break
    case 'temple': {
      const marble = tint('#ece8e0')
      row(gy - 1, bx, bx + 20, tint('#d8d4cc')); row(gy - 2, bx + 1, bx + 19, marble)
      for (const x of [bx + 2, bx + 6, bx + 10, bx + 14, bx + 18]) rect(x, gy - 9, x, gy - 3, marble)
      row(gy - 10, bx + 1, bx + 19, marble); row(gy - 11, bx + 1, bx + 19, tint('#c8c4bc'))
      for (let i = 0; i < 4; i++) row(gy - 12 - i, bx + 2 + i * 2, bx + 18 - i * 2, marble)
      break
    }
    case 'castle': {
      const stone = tint('#8a8a90')
      const stone2 = tint('#76767c')
      rect(bx, gy - 8, bx + 20, gy - 1, stone)
      for (let x = bx; x <= bx + 12; x += 2) set(x, gy - 9, stone)
      rect(bx + 13, gy - 15, bx + 19, gy - 1, stone2)
      for (let x = bx + 13; x <= bx + 19; x += 2) set(x, gy - 16, stone2)
      rect(bx + 16, gy - 20, bx + 16, gy - 17, tint('#5a4a3a')); rect(bx + 17, gy - 20, bx + 19, gy - 19, trim)
      rect(bx + 4, gy - 5, bx + 7, gy - 1, door); set(bx + 16, gy - 12, win); set(bx + 16, gy - 8, win)
      break
    }
    case 'timber': {
      const beam = tint('#6a4a2a')
      rect(bx, gy - 7, bx + 14, gy - 1, tint('#ece4d4'))
      for (const x of [bx, bx + 4, bx + 10, bx + 14]) rect(x, gy - 7, x, gy - 1, beam)
      row(gy - 4, bx, bx + 14, beam)
      for (let i = 0; i < 7; i++) row(gy - 8 - i, bx - 1 + i, bx + 15 - i, tint('#a8443a'))
      rect(bx + 6, gy - 3, bx + 8, gy - 1, door); rect(bx + 2, gy - 6, bx + 3, gy - 5, win); rect(bx + 11, gy - 6, bx + 12, gy - 5, win)
      break
    }
    case 'brick': {
      rect(bx, gy - 13, bx + 14, gy - 1, tint('#9a4a3a'))
      for (const wy of [gy - 11, gy - 7]) for (const wx of [bx + 2, bx + 6, bx + 10]) rect(wx, wy, wx + 1, wy + 1, win)
      rect(bx + 6, gy - 3, bx + 8, gy - 1, door)
      rect(bx + 11, gy - 17, bx + 12, gy - 14, tint('#7a3a2a'))
      if (smoke) { set(bx + 12, gy - 19, '#9a9a9a'); set(bx + 13, gy - 21, '#b0b0b0'); set(bx + 12, gy - 23, '#c8c8c8') }
      break
    }
    case 'hut':
      rect(bx + 3, gy - 5, bx + 12, gy - 1, tint('#8a6a44')); rect(bx + 7, gy - 4, bx + 8, gy - 1, door)
      for (let i = 0; i < 7; i++) row(gy - 6 - i, bx + 1 + i, bx + 14 - i, tint(i % 2 ? '#c8a45a' : '#b8944a'))
      break
    case 'stepPyramid':
      for (let k = 0; k < 5; k++) rect(bx + k * 2, gy - 3 - k * 3, bx + 22 - k * 2, gy - 1 - k * 3, tint(k % 2 ? '#a8a090' : '#b8b0a0'))
      rect(bx + 10, gy - 15, bx + 12, gy - 1, tint('#d0c8b8')); rect(bx + 8, gy - 18, bx + 14, gy - 16, tint('#8a3a2a'))
      break
    case 'yurt':
      rect(bx + 2, gy - 5, bx + 14, gy - 1, tint('#ece8e0')); row(gy - 6, bx + 3, bx + 13, tint('#ece8e0')); row(gy - 7, bx + 5, bx + 11, tint('#ece8e0')); row(gy - 8, bx + 7, bx + 9, tint('#ece8e0'))
      row(gy - 4, bx + 2, bx + 14, tint('#a8322a')); rect(bx + 7, gy - 3, bx + 9, gy - 1, tint('#a8322a'))
      break
    case 'cave':
      for (let i = 0; i < 11; i++) row(gy - 1 - i, bx + i, bx + 22 - i, tint(i < 3 ? '#6a6460' : '#7a746e'))
      rect(bx + 8, gy - 6, bx + 14, gy - 1, '#1d1a1a'); row(gy - 7, bx + 9, bx + 13, '#1d1a1a')
      row(gy - 1, bx + 2, bx + 5, tint(WOOD)); set(bx + 3, gy - 2, '#e8702a'); set(bx + 4, gy - 3, '#ffd870')
      break
  }
}
