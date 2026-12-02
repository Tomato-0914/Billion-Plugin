// 名人数据检查：node tests/famous.js
import assert from 'node:assert/strict'
import { FAMOUS, famousPerson } from '../model/famous.js'
import { DEATH_CAP } from '../model/data.js'

const GRADES = ['EX', 'SSS', 'SS', 'S', 'A', 'B', 'C', 'D', 'E']
const REGIONS = ['cn', 'nea', 'sa', 'sea', 'wa', 'eu', 'af', 'am', 'oc']
const errors = []
const names = new Set()
for (const f of FAMOUS) {
  const bad = msg => errors.push(`${f.name}：${msg}`)
  if (names.has(f.name)) bad('重名')
  names.add(f.name)
  if (f.grades.length !== 6 || !f.grades.every(g => GRADES.includes(g))) bad('评级格式')
  if (!f.grades.includes('EX') && !f.grades.includes('SSS')) bad('没有 SSS 或 EX')
  if (f.deathYear <= f.year || f.deathYear - f.year > 105) bad(`寿命 ${f.deathYear - f.year}`)
  if (f.deathYear > DEATH_CAP) bad('还没去世或晚于上限')
  if (!['男', '女'].includes(f.sex)) bad('性别')
  if (!REGIONS.includes(f.region)) bad('地区')
  if (f.talents[0]?.rank !== f.rarity) bad('招牌天赋稀有度和卡不一致')
  if (f.talents.some(t => t.rank === undefined || t.rank > f.rarity)) bad('天赋稀有度')
  if (new Set(f.talents.map(t => t.name)).size !== f.talents.length) bad('天赋重复')
  if (f.bio.length > 34) bad(`简介 ${f.bio.length} 字，超过 34`)
  if (!f.era || !f.job) bad('缺朝代或身份')
  const p = famousPerson(f.key, 123456789)
  if (!p || p.age > p.life) bad('生成失败')
}
const cn = FAMOUS.filter(f => f.region === 'cn').length
const women = FAMOUS.filter(f => f.sex === '女').length
const byRegion = {}
for (const f of FAMOUS) byRegion[f.region] = (byRegion[f.region] || 0) + 1
console.log(`名人 ${FAMOUS.length} 位：中国 ${cn}，其他 ${FAMOUS.length - cn}；女性 ${women}；神话 ${FAMOUS.filter(f => f.rarity === 4).length}，传说 ${FAMOUS.filter(f => f.rarity === 3).length}`)
console.log('各地区', JSON.stringify(byRegion))
assert.deepEqual(errors, [], '\n' + errors.join('\n'))
console.log('\n全部通过')
