import { yearText } from '../model/person.js'
import { RARITIES } from '../model/data.js'
import { cardText } from '../model/card.js'
import { getConfig } from '../model/config.js'
import { useDaily, getCard, listCards, getBag, takePack } from '../model/store.js'
import { render } from '../model/render.js'
import { cardView, rowView, livedText } from '../model/view.js'
import { PACKS, findPack, rollDailyPack, packListText } from '../model/packs.js'
import { openPack, personOf, prepare } from '../model/game.js'
import { withLock } from '../model/lock.js'

const PAGE_SIZE = 15
const PACK_NAMES = Object.values(PACKS).map(p => p.name.replace(/包$/, '')).join('|')

const ownerName = e => e.sender?.card || e.sender?.nickname || '旅人'

const spanText = years => years >= 10000 ? `${+(years / 10000).toFixed(1)} 万年` : `${years} 年`

// 卡包里有什么、怎么开
export const bagHint = bag => {
  const kinds = Object.keys(bag)
  if (!kinds.length) return ''
  const list = kinds.flatMap(k => Array(bag[k]).fill(k))
  return `卡包里还有：${packListText(list)}\n发送 #开${PACKS[kinds[0]].name} 打开`
}

export class BillionOpen extends plugin {
  constructor () {
    super({
      name: '众生图鉴',
      dsc: '开包，抽取人类历史上出生过的一个人',
      event: 'message',
      priority: 500,
      rule: [
        { reg: '^#?开包$', fnc: 'open' },
        { reg: `^#?开(包\\s*)?(${PACK_NAMES})包?$`, fnc: 'open' },
        { reg: '^#?(我的)?卡册\\s*\\d*$', fnc: 'album' },
        { reg: '^#?卡片\\s*\\d+$', fnc: 'detail' }
      ]
    })
  }

  // 合并 QQBot 绑定前的数据、记录群成员
  async prepare () {
    const n = await prepare(this.e)
    if (n) await this.reply(`已把你绑定 QQ 前在官方机器人上的 ${n} 张卡和卡包并入卡册`)
  }

  async open () {
    const uid = this.e.user_id
    const name = this.e.msg.replace(/^#?开(包\s*)?/, '')
    const kind = name ? findPack(name) : 'base'
    if (!kind) return false
    await this.prepare()
    await withLock(uid, () => kind === 'base' ? this.openDaily() : this.openFromBag(kind),
      () => this.reply('上一包还没开完，稍等一下'))
    return true
  }

  // 每日包：有几率变成特殊包
  async openDaily () {
    const uid = this.e.user_id
    const cfg = getConfig()
    const limit = Number(cfg.dailyLimit) || 3
    const free = cfg.masterNoLimit && this.e.isMaster
    const used = free ? 0 : await useDaily(uid, limit)
    if (used === false) {
      const hint = bagHint(await getBag(uid))
      await this.reply(`今天的 ${limit} 包已经开完了\n${hint || '明天再来吧，也可以发 #开包签到 领一个卡包'}`)
      return
    }
    const kind = rollDailyPack()
    const tips = kind === 'base' ? [] : [`这一包变成了【${PACKS[kind].name}】！`]
    await this.sendOpen(kind, tips, free ? '主人不限次数' : `今日还剩 ${limit - used} 包`)
  }

  async openFromBag (kind) {
    const uid = this.e.user_id
    if (!await takePack(uid, kind)) {
      const hint = bagHint(await getBag(uid))
      await this.reply(`你没有${PACKS[kind].name}${hint ? '\n' + hint : '\n升级、达成成就、#开包签到 都能获得卡包'}`)
      return
    }
    const left = (await getBag(uid))[kind] || 0
    await this.sendOpen(kind, [], left ? `还剩 ${left} 个${PACKS[kind].name}` : '')
  }

  async sendOpen (kind, tips, footer) {
    await this.reply(`${kind === 'base' ? '' : PACKS[kind].name}开包中…`)
    const { person, notes } = await openPack(this.e.user_id, kind)
    const text = [...tips, ...notes, footer].filter(Boolean).join('\n')
    const img = await render('card', cardView(person, {
      owner: ownerName(this.e),
      time: Date.now(),
      pack: kind === 'base' ? '' : PACKS[kind].name
    }), this.e.user_id)
    await this.reply(img ? (text ? [img, text] : img) : `${cardText(person)}${text ? '\n—— ' + text.replace(/\n/g, '\n—— ') : ''}`)
  }

  async album () {
    await this.prepare()
    const cards = await listCards(this.e.user_id)
    if (!cards.length) {
      await this.reply('卡册还是空的，发送 #开包 抽第一张吧')
      return true
    }
    // 稀有度高的在前，同稀有度按最强一项排，再按获得时间
    const people = cards.map(c => ({ ...c, p: personOf(c) }))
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
      famous: new Set(people.filter(p => p.famous).map(p => p.famous)).size,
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
    await this.prepare()
    const id = Number(this.e.msg.match(/\d+/)[0])
    const card = await getCard(this.e.user_id, id)
    if (!card) {
      await this.reply('你的卡册里没有这张卡')
      return true
    }
    await this.reply('正在取出卡片…')
    const p = personOf({ id, ...card })
    const img = await render('card', cardView(p, {
      owner: ownerName(this.e),
      time: card.time,
      pack: card.pack === 'base' ? '' : PACKS[card.pack]?.name,
      talentLimit: 6
    }), this.e.user_id)
    await this.reply(img || cardText(p))
    return true
  }
}
