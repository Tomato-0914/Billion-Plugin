import { generatePerson, rollRarity } from '../model/person.js'
import { RARITIES } from '../model/data.js'
import { newId } from '../model/rng.js'
import { cardText } from '../model/card.js'
import { getConfig } from '../model/config.js'
import { useDaily, addCard, getCard, listCards } from '../model/store.js'

export class BillionOpen extends plugin {
  constructor () {
    super({
      name: '众生图鉴',
      dsc: '开包，抽取人类历史上出生过的一个人',
      event: 'message',
      priority: 500,
      rule: [
        { reg: '^#?开包$', fnc: 'open' },
        { reg: '^#?(我的)?卡册$', fnc: 'album' },
        { reg: '^#?卡片\\s*\\d+$', fnc: 'detail' },
        { reg: '^#?(开包|众生图鉴)(帮助|说明)$', fnc: 'help' }
      ]
    })
  }

  async open () {
    const cfg = getConfig()
    const limit = Number(cfg.dailyLimit) || 3
    const free = cfg.masterNoLimit && this.e.isMaster
    const used = free ? 0 : await useDaily(this.e.user_id, limit)
    if (used === false) {
      await this.reply(`今天的 ${limit} 包已经开完了，明天再来吧`, true)
      return true
    }
    const rarity = rollRarity()
    const id = newId()
    await addCard(this.e.user_id, id, rarity)
    const left = free ? '主人不限次数' : `今日还剩 ${limit - used} 包`
    await this.reply(`${cardText(generatePerson(id, rarity))}\n—— ${left}`, true)
    return true
  }

  async album () {
    const cards = await listCards(this.e.user_id)
    if (!cards.length) {
      await this.reply('卡册还是空的，发送 #开包 抽第一张吧', true)
      return true
    }
    const counts = RARITIES.map((t, i) => `${t.name} ${cards.filter(c => c.rarity === i).length}`)
    // 最珍贵：稀有度最高，其次最强一项能力最强
    const maxRarity = Math.max(...cards.map(c => c.rarity))
    const best = cards.filter(c => c.rarity === maxRarity)
      .map(c => generatePerson(c.id, c.rarity))
      .sort((a, b) => a.attrs[a.best].p - b.attrs[b.best].p)[0]
    await this.reply([
      `【卡册】共 ${cards.length} 张`,
      counts.slice(0, 3).join('　'),
      counts.slice(3).join('　'),
      `最珍贵：【${best.rarityName}】${best.name}`,
      `编号 ${best.id}`,
      '发送 #卡片 编号 查看详情'
    ].join('\n'), true)
    return true
  }

  async detail () {
    const id = Number(this.e.msg.match(/\d+/)[0])
    const rarity = await getCard(this.e.user_id, id)
    if (rarity === null) {
      await this.reply('你的卡册里没有这张卡', true)
      return true
    }
    await this.reply(cardText(generatePerson(id, rarity)), true)
    return true
  }

  async help () {
    const limit = Number(getConfig().dailyLimit) || 3
    await this.reply([
      '【众生图鉴】从人类历史上出生过的一千多亿人里，随机抽出一个人',
      `#开包　开一包（每天 ${limit} 包）`,
      '#卡册　看收集情况',
      '#卡片 编号　查看某张卡',
      '稀有度：普通 / 稀有 / 史诗 / 传说 / 神话',
      '能力评级：E D C B A S SS SSS EX'
    ].join('\n'))
    return true
  }
}
