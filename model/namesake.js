// 前世、同名用到的名字处理
import { CN_SURNAMES, CN_GIVEN, WORLD_NAMES } from './data.js'

// 只允许中文、字母、间隔号和空格，1~12 个字
export function cleanName (raw) {
  const name = String(raw).replace(/\s+/g, ' ').trim()
  if (!name || [...name].length > 12) return null
  if (!/^[一-龥A-Za-z·• ]+$/.test(name)) return null
  const out = name.replace(/•/g, '·')
  // 中文名去掉空格
  return /[\u4e00-\u9fa5]/.test(out) ? out.replace(/ /g, '') : out
}

// 名字 -> 48 位编号（同一个名字永远一样）
export function nameSeed (name) {
  let a = 0x811c9dc5
  let b = 0x9e3779b1
  for (const ch of name.normalize('NFKC').toLowerCase()) {
    const c = ch.codePointAt(0)
    a = Math.imul(a ^ c, 0x01000193) >>> 0
    b = Math.imul((b + c) ^ (b >>> 15), 0x85ebca6b) >>> 0
  }
  return a * 65536 + (b & 0xffff)
}

const SURNAMES = CN_SURNAMES.map(([s]) => s).sort((x, y) => y.length - x.length)
const FEMALE_CN = new Set(CN_GIVEN.female)
const MALE_CN = new Set(CN_GIVEN.male)

// 每组名单：{ region, place, lists, minYear }
const NAME_LISTS = Object.entries(WORLD_NAMES).flatMap(([region, entry]) => {
  if (Array.isArray(entry)) return [{ region, lists: entry }]
  if (entry.split) return [{ region, lists: entry.early }, { region, lists: entry.late, minYear: entry.split }]
  return Object.entries(entry).map(([place, lists]) => ({ region, place, lists }))
})

function worldMatch (name) {
  const parts = name.split('·')
  for (const g of NAME_LISTS) {
    const [male, female, family] = g.lists
    const sexOf = given => male.includes(given) ? '男' : female.includes(given) ? '女' : null
    // 名·姓 或单名
    let sex = sexOf(parts[0])
    if (sex && (parts.length === 1 || family.includes(parts[1]))) return { ...g, sex }
    // 姓在前（田中太郎、阮文雄）
    const fam = family.find(f => name.startsWith(f) && sexOf(name.slice(f.length)))
    if (fam) {
      sex = sexOf(name.slice(fam.length))
      return { ...g, sex }
    }
  }
  return null
}

// 同名：猜这个名字来自哪里，返回生成人物的选项
export function namesakeOptions (name) {
  const world = worldMatch(name)
  if (world) return { regions: [world.region], place: world.place || null, sex: world.sex, minYear: world.minYear ?? -3000, name }
  if (/[一-龥]/.test(name)) {
    const surname = SURNAMES.find(s => name.startsWith(s) && name.length > s.length)
    const given = surname ? name.slice(surname.length) : name
    const last = given.slice(-1)
    const sex = FEMALE_CN.has(last) && !MALE_CN.has(last) ? '女' : MALE_CN.has(last) && !FEMALE_CN.has(last) ? '男' : null
    // 有姓氏的中文名：夏以后
    return { regions: ['cn'], sex, minYear: -2070, name }
  }
  // 拉丁字母：按欧洲人处理
  return { regions: ['eu'], sex: null, minYear: -1000, name }
}
