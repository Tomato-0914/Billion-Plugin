// 生成器自测：node tests/sim.js
import assert from 'node:assert/strict'
import { generatePerson, rollRarity, gradeOf } from '../model/person.js'
import { RARITIES, DEATH_CAP, BIRTH_CAP } from '../model/data.js'
import { makeRng, newId } from '../model/rng.js'
import { cardText } from '../model/card.js'
import { talentsOf } from '../model/talents.js'
import { isBlockedName } from '../model/blocklist.js'

const N = 200000
const rand = makeRng(20261201)
const tiers = [0, 0, 0, 0, 0]
const eras = { '<-8000': 0, '-8000~1': 0, '1~1500': 0, '1500~1800': 0, '1800+': 0 }
const regions = {}
let kids = 0
let lifeSum = 0

for (let i = 0; i < N; i++) {
  const rarity = rollRarity(rand)
  const id = Math.floor(rand() * 2 ** 48)
  const p = generatePerson(id, rarity)
  tiers[rarity]++
  const y = p.year
  eras[y < -8000 ? '<-8000' : y < 1 ? '-8000~1' : y < 1500 ? '1~1500' : y < 1800 ? '1500~1800' : '1800+']++
  regions[p.region] = (regions[p.region] || 0) + 1
  if (p.job === '孩童') kids++
  lifeSum += p.life

  assert.ok(p.name && p.name.length <= 12, `名字异常 ${p.name}`)
  assert.ok(!isBlockedName(p.name), `生成了敏感名字 ${p.name}`)
  assert.ok(p.year <= BIRTH_CAP, '出生晚于上限')
  assert.ok(p.year + p.life / 12 <= DEATH_CAP + 1, `去世晚于 ${DEATH_CAP}: ${p.year} + ${p.life}`)
  assert.ok(p.age >= 0 && p.age <= p.life && p.left === p.life - p.age)
  assert.ok(p.era && p.place && p.job)
  // 最强一项的评级与稀有度一致
  const want = ['N', 'S', 'SS', 'SSS', 'EX'][rarity]
  const got = p.attrs[p.best].grade
  if (rarity === 0) assert.ok(!['S', 'SS', 'SSS', 'EX'].includes(got), `普通卡出现 ${got}`)
  else assert.equal(got, want, `${p.rarityKey} 最强评级为 ${got}`)

  // 天赋：1~6 个、不重复、不超过卡的稀有度，高稀有度卡有同级招牌天赋
  if (i % 20 === 0) {
    const t = talentsOf(p)
    assert.ok(t.length >= 1 && t.length <= 6, `天赋数 ${t.length}`)
    assert.equal(new Set(t.map(x => x.name)).size, t.length, '天赋重复')
    assert.ok(t.every(x => x.rank <= Math.max(rarity, 1)), '天赋超过卡的稀有度')
    if (rarity > 0) assert.equal(t[0].rank, rarity, '缺少招牌天赋')
  }
}

// 同一编号同一稀有度永远是同一个人
const id = newId()
assert.deepEqual(generatePerson(id, 3), generatePerson(id, 3))
assert.deepEqual(talentsOf(generatePerson(id, 3)), talentsOf(generatePerson(id, 3)))
assert.equal(gradeOf(0.3), 'C')

const pct = n => (n / N * 100).toFixed(2) + '%'
const total = RARITIES.reduce((s, t) => s + t.weight, 0)
console.log('稀有度', RARITIES.map((t, i) => `${t.name} ${pct(tiers[i])}（期望 ${(t.weight / total * 100).toFixed(2)}%）`).join('，'))
console.log('时代', Object.entries(eras).map(([k, v]) => `${k} ${pct(v)}`).join('，'))
console.log('地区', Object.entries(regions).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v)}`).join('，'))
console.log('孩童夭折', pct(kids), '平均寿命', (lifeSum / N / 12).toFixed(1), '岁')
for (let r = 0; r < 5; r++) console.log('\n' + cardText(generatePerson(Math.floor(rand() * 2 ** 48), r)))
console.log('\n全部通过')
