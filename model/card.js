import { yearText, ageText } from './person.js'

// 卡片的纯文字版（P0 用，之后换成图片）
export function cardText (p) {
  const lifeYears = Math.floor(p.life / 12)
  const lived = lifeYears ? lifeYears + '岁' : ageText(p.life)
  const lines = [
    `【${p.rarityName} ${p.rarityKey}】${p.name}`,
    `${p.era} · ${p.place} · ${p.sex} · ${p.job}`,
    // 史前年份是约数，生卒年会撞在一起，只写享年
    p.year > -3000
      ? `${yearText(p.year)}生，${yearText(p.deathYear)}卒（享年${lived}）`
      : `${yearText(p.year)}生，享年${lived}`,
    `抽到时 ${ageText(p.age)}，${p.left ? '还能活 ' + ageText(p.left).replace('岁', '年') : '生命的最后时刻'}`
  ]
  const attrs = p.attrs.map(a => `${a.name} ${a.grade}`)
  lines.push(attrs.slice(0, 3).join('　'), attrs.slice(3).join('　'))
  lines.push(`✦ ${p.line}`, `编号 ${p.id}`)
  return lines.join('\n')
}
