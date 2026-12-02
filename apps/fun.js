import { generatePerson, rollRarity } from '../model/person.js'
import { RARITIES } from '../model/data.js'
import { makeRng, newId } from '../model/rng.js'
import { cardText } from '../model/card.js'
import { render } from '../model/render.js'
import { cardView } from '../model/view.js'
import { FAMOUS_SHARE_FIXED, tuning } from '../model/level.js'
import { famousPool, pickFamous, famousPerson } from '../model/famous.js'
import { cleanName, nameSeed, namesakeOptions } from '../model/namesake.js'
import { isBlockedName } from '../model/blocklist.js'
import { withButtons, button } from '../model/buttons.js'

const lastUse = new Map()
const BASE_WEIGHTS = RARITIES.map(t => t.weight)

const ADULT = 15 * 12

// 前世：同一个名字永远是同一个人，也可能是名人；娱乐用，只要活到成年的人
function pastLife (name) {
  const seed = nameSeed(name)
  let person
  for (let k = 0; k < 30; k++) {
    const id = (seed + k) % 2 ** 48
    const r = makeRng(id * 5 + 2)
    const rarity = rollRarity(r, BASE_WEIGHTS)
    const share = FAMOUS_SHARE_FIXED[rarity] || 0
    const famous = share && r() < share ? pickFamous(r, famousPool(rarity)) : null
    person = famous ? famousPerson(famous.key, id) : generatePerson(id, rarity)
    if (person.life >= ADULT) break
  }
  return person
}

// 同名：随机找一个历史上叫这个名字的成年人
function namesake (name) {
  const opts = namesakeOptions(name)
  const rarity = rollRarity()
  let person
  for (let k = 0; k < 30; k++) {
    person = generatePerson(newId(), rarity, opts)
    if (person.life >= ADULT) break
  }
  return person
}

export class BillionFun extends plugin {
  constructor () {
    super({
      name: '众生图鉴-前世同名',
      dsc: '测前世、找同名的古人（娱乐，不进卡册）',
      event: 'message',
      priority: 500,
      rule: [
        { reg: '^#?(测)?前世\\s*.+$', fnc: 'past' },
        { reg: '^#?(找)?同名\\s*.+$', fnc: 'same' }
      ]
    })
  }

  async past () {
    return this.run(/^#?(测)?前世\s*/, '前世', name => ({
      person: pastLife(name),
      banner: `「${name}」的前世是……`,
      tag: '前世'
    }))
  }

  async same () {
    return this.run(/^#?(找)?同名\s*/, '同名', name => ({
      person: namesake(name),
      banner: `历史上的另一个「${name}」`,
      tag: '同名之人'
    }))
  }

  async run (prefix, label, make) {
    const name = cleanName(this.e.msg.replace(prefix, ''))
    if (!name) {
      await this.reply(`名字只能用中文或字母，最多 12 个字，例如 #${label} 张三`)
      return true
    }
    if (isBlockedName(name)) {
      await this.reply('这个名字换一个吧')
      return true
    }
    const key = `${this.e.user_id}:${label}`
    const wait = (lastUse.get(key) || 0) + tuning().funCooldown - Date.now()
    if (wait > 0) {
      await this.reply(`慢一点，${Math.ceil(wait / 1000)} 秒后再试`)
      return true
    }
    lastUse.set(key, Date.now())

    const { person, banner, tag } = make(name)
    await this.reply(`正在翻找${label === '前世' ? '前世' : '同名的人'}…`)
    const img = await render('card', cardView(person, { banner, pack: tag, showId: false, talentLimit: 6 }), this.e.user_id)
    await this.reply(withButtons(this.e, img || `${banner}\n${cardText(person).replace(/\n编号 \d+$/, '')}`,
      [{ text: '测前世', input: '#前世 ' }, { text: '找同名', input: '#同名 ' }, button('开包', '#开包')]))
    return true
  }
}
