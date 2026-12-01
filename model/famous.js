import { makeRng, pick } from './rng.js'
import { REGIONS, ATTRS, RARITIES, CN_ERAS, JP_ERAS, WORLD_ERAS } from './data.js'
import { FAMOUS_ROWS } from './famous-data.js'

// 评级 -> 代表性的“比他强的人所占比例”
const GRADE_P = { EX: 3e-10, SSS: 1e-7, SS: 1e-5, S: 1e-3, A: 0.03, B: 0.12, C: 0.35, D: 0.65, E: 0.9 }
const RARITY_INDEX = Object.fromEntries(RARITIES.map((t, i) => [t.key, i]))

// 公元前写成负数（-551），换成天文纪年（0 为公元前 1 年）
const astro = y => y < 0 ? y + 1 : y

const findEra = (list, year) => {
  let name = list[0][1]
  for (const [from, n] of list) if (year >= from) name = n
  return name
}

export const FAMOUS = FAMOUS_ROWS.map(row => {
  const grades = row.grades.split(' ')
  const year = astro(row.birth)
  const deathYear = astro(row.death)
  const rarity = grades.includes('EX') ? 4 : 3
  const active = Math.min(year + 40, deathYear)
  const era = row.era ||
    (row.region === 'cn' ? findEra(CN_ERAS, active) : findEra(row.place === '日本' ? JP_ERAS : WORLD_ERAS, active))
  return {
    ...row,
    key: row.name,
    year,
    deathYear,
    rarity,
    era,
    grades,
    talents: row.talents.split(' ').map(t => {
      const [name, key] = t.split(':')
      return { name, rank: RARITY_INDEX[key] }
    })
  }
})

export const FAMOUS_BY_KEY = new Map(FAMOUS.map(f => [f.key, f]))

// 某稀有度、某些地区里的名人（regions 为空表示不限）
export function famousPool (rarity, regions = null) {
  return FAMOUS.filter(f => f.rarity === rarity && (!regions || regions.includes(f.region)))
}

export const pickFamous = (r, list) => list.length ? pick(r, list) : null

// 名人卡：生平固定，抽到时的年龄由编号决定
export function famousPerson (key, id) {
  const f = FAMOUS_BY_KEY.get(key)
  if (!f) return null
  const r = makeRng(id)
  const life = (f.deathYear - f.year) * 12 + Math.floor(r() * 12)
  const age = Math.floor(r() * (life + 1))
  const attrs = f.grades.map((g, i) => ({ name: ATTRS[i], p: GRADE_P[g], grade: g }))
  // 最强一项：评级最高的，同级取靠前的
  const best = attrs.reduce((b, a, i) => a.p < attrs[b].p ? i : b, 0)
  const tier = RARITIES[f.rarity]
  return {
    id,
    famous: f.key,
    rarity: f.rarity,
    rarityKey: tier.key,
    rarityName: tier.name,
    name: f.name,
    sex: f.sex,
    year: f.year,
    deathYear: f.deathYear,
    region: REGIONS[f.region],
    place: f.place,
    era: f.era,
    job: f.job,
    life,
    age,
    left: life - age,
    attrs,
    best,
    talents: f.talents,
    line: f.bio
  }
}
