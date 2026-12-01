import { generatePerson, rollRarity, yearText } from '../model/person.js'
import { RARITIES } from '../model/data.js'
import { newId } from '../model/rng.js'
import { cardText } from '../model/card.js'
import { getConfig } from '../model/config.js'
import { useDaily, addCard, getCard, listCards } from '../model/store.js'
import { render } from '../model/render.js'
import { cardView, rowView, livedText } from '../model/view.js'

const PAGE_SIZE = 15

const ownerName = e => e.sender?.card || e.sender?.nickname || '旅人'

const spanText = years => years >= 10000 ? `${+(years / 10000).toFixed(1)} 万年` : `${years} 年`

export class BillionOpen extends plugin {
  constructor () {
    super({
      name: '众生图鉴',
      dsc: '开包，抽取人类历史上出生过的一个人',
      event: 'message',
      priority: 500,
      rule: [
        { reg: '^#?开包$', fnc: 'open' },
        { reg: '^#?(我的)?卡册\\s*\\d*$', fnc: 'album' },
        { reg: '^#?卡片\\s*\\d+$', fnc: 'detail' }
      ]
    })
  }

  async open () {
    const cfg = getConfig()
    const limit = Number(cfg.dailyLimit) || 3
    const free = cfg.masterNoLimit && this.e.isMaster
    const used = free ? 0 : await useDaily(this.e.user_id, limit)
    if (used === false) {
      await this.reply(`今天的 ${limit} 包已经开完了，明天再来吧`)
      return true
    }
    const rarity = rollRarity()
    const id = newId()
    await addCard(this.e.user_id, id, rarity)
    await this.reply('开包中…')
    const p = generatePerson(id, rarity)
    const tip = free ? '主人不限次数' : `今日还剩 ${limit - used} 包`
    const img = await render('card', cardView(p, { owner: ownerName(this.e), time: Date.now() }), this.e.user_id)
    await this.reply(img ? [img, tip] : `${cardText(p)}\n—— ${tip}`)
    return true
  }

  async album () {
    const cards = await listCards(this.e.user_id)
    if (!cards.length) {
      await this.reply('卡册还是空的，发送 #开包 抽第一张吧')
      return true
    }
    // 稀有度高的在前，同稀有度按最强一项排，再按获得时间
    const people = cards.map(c => ({ ...c, p: generatePerson(c.id, c.rarity) }))
      .sort((a, b) => b.rarity - a.rarity || a.p.attrs[a.p.best].p - b.p.attrs[b.p.best].p || b.time - a.time)
      .map(c => c.p)
    const pages = Math.ceil(people.length / PAGE_SIZE)
    const page = Number(this.e.msg.match(/\d+/)?.[0] || 1)
    if (page < 1 || page > pages) {
      await this.reply(`卡册只有 ${pages} 页`)
      return true
    }

    const oldest = people.reduce((a, b) => b.year < a.year ? b : a)
    const longest = people.reduce((a, b) => b.life > a.life ? b : a)
    const newest = people.reduce((a, b) => b.year > a.year ? b : a)
    const data = {
      owner: ownerName(this.e),
      total: people.length,
      regions: new Set(people.map(p => p.place)).size,
      span: spanText(newest.year - oldest.year),
      counts: RARITIES.map((t, i) => ({ key: t.key, name: t.name, n: cards.filter(c => c.rarity === i).length })),
      facts: [
        { label: '最古老的人', name: oldest.name, note: yearText(oldest.year) },
        { label: '最长寿的人', name: longest.name, note: `享年 ${livedText(longest)}` },
        { label: '最珍贵的卡', name: people[0].name, note: `${people[0].rarityName} · ${rowView(people[0]).best || '普通人'}` }
      ],
      rows: people.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(rowView),
      page,
      pages
    }
    await this.reply('正在翻开卡册…')
    const img = await render('album', data, this.e.user_id)
    if (img) {
      await this.reply(img)
      return true
    }
    await this.reply([
      `【卡册】共 ${cards.length} 张`,
      data.counts.map(c => `${c.name} ${c.n}`).join('　'),
      `最珍贵：【${people[0].rarityName}】${people[0].name}`,
      `编号 ${people[0].id}`,
      '发送 #卡片 编号 查看详情'
    ].join('\n'))
    return true
  }

  async detail () {
    const id = Number(this.e.msg.match(/\d+/)[0])
    const card = await getCard(this.e.user_id, id)
    if (!card) {
      await this.reply('你的卡册里没有这张卡')
      return true
    }
    await this.reply('正在取出卡片…')
    const p = generatePerson(id, card.rarity)
    const img = await render('card', cardView(p, { owner: ownerName(this.e), time: card.time }), this.e.user_id)
    await this.reply(img || cardText(p))
    return true
  }
}
