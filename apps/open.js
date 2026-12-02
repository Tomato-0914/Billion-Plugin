import { yearText } from '../model/person.js'
import { RARITIES } from '../model/data.js'
import { cardText } from '../model/card.js'
import { getConfig } from '../model/config.js'
import { useDaily, dailyUsed, getCard, listCards, getBag, takePack, getUser, today } from '../model/store.js'
import { render } from '../model/render.js'
import { cardView, rowView, miniView, livedText } from '../model/view.js'
import { PACKS, PACK_KEYS, findPack, rollDailyPack, packListText } from '../model/packs.js'
import { openPack, personOf, prepare } from '../model/game.js'
import { withLock } from '../model/lock.js'
import { withButtons, afterOpenButtons, button, imageWithText } from '../model/buttons.js'

const PAGE_SIZE = 15
// 一次最多开几包
const MAX_BATCH = 10
const PACK_NAMES = Object.values(PACKS).map(p => p.name.replace(/包$/, '')).join('|')
const ALL_REG = /^#?(全部开包|开包全部|一键开包|开全部包?)$/

// “#开包” “#开稀有包” “#开包 稀有包 x5” “#开包3” “#全部开包” -> { kind, count, all }
function parseOpen (msg) {
  if (ALL_REG.test(msg)) return { kind: null, count: MAX_BATCH, all: true }
  const m = msg.match(/^#?开(?:包\s*)?(.*?)\s*(?:[x×*]\s*)?(\d*)\s*[包个]?$/)
  if (!m) return null
  const kind = m[1] ? findPack(m[1]) : 'base'
  if (!kind) return null
  const count = Math.min(MAX_BATCH, Math.max(1, Number(m[2]) || 1))
  return { kind, count, all: false }
}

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
        { reg: `^#?开(包\\s*)?((${PACK_NAMES})包?)?\\s*([x×*]\\s*)?\\d*\\s*[包个]?$`, fnc: 'open' },
        { reg: ALL_REG.source, fnc: 'open' },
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
    const req = parseOpen(this.e.msg.trim())
    if (!req) return false
    await this.prepare()
    await withLock(this.e.user_id, () => this.openMany(req), () => this.reply('上一包还没开完，稍等一下'))
    return true
  }

  // 先排好要开的包：每日包（有几率变身）+ 卡包里的包，最多 MAX_BATCH 个
  async openMany ({ kind, count, all }) {
    const uid = this.e.user_id
    const cfg = getConfig()
    const limit = Number(cfg.dailyLimit) || 3
    const free = cfg.masterNoLimit && this.e.isMaster
    const want = all ? MAX_BATCH : count
    const plan = []

    if (all || kind === 'base') {
      // “全部开包”时主人不限次数也只开剩余的每日包，避免无限开
      const dailyWant = all && free ? 0 : want
      for (let i = 0; i < dailyWant; i++) {
        if (!free && await useDaily(uid, limit) === false) break
        const k = rollDailyPack()
        plan.push({ kind: k, tip: k === 'base' ? '' : `变成了【${PACKS[k].name}】` })
      }
    }
    if (all || kind !== 'base') {
      for (const k of all ? PACK_KEYS.filter(x => x !== 'base') : [kind]) {
        while (plan.length < want && await takePack(uid, k)) plan.push({ kind: k, tip: '' })
      }
    }

    if (!plan.length) {
      const hint = bagHint(await getBag(uid))
      const msg = kind && kind !== 'base'
        ? `你没有${PACKS[kind].name}${hint ? '\n' + hint : '\n升级、达成成就、#开包签到 都能获得卡包'}`
        : `今天的 ${limit} 包已经开完了\n${hint || '明天再来吧，也可以发 #开包签到 领一个卡包'}`
      await this.reply(withButtons(this.e, msg, ...await this.nextButtons()))
      return
    }

    const single = plan.length === 1
    await this.reply(single
      ? `${plan[0].kind === 'base' ? '' : PACKS[plan[0].kind].name}开包中…`
      : `一口气开 ${plan.length} 包中…`)

    const results = []
    const notes = []
    for (const p of plan) {
      const r = await openPack(uid, p.kind)
      results.push({ ...r, tip: p.tip })
      notes.push(...r.notes)
    }

    // 底部提示：每日包还剩几包、卡包还剩什么
    const bag = await getBag(uid)
    const footer = []
    if (all || kind === 'base') footer.push(free ? '主人不限次数' : `今日还剩 ${Math.max(0, limit - await dailyUsed(uid))} 包`)
    if (kind && kind !== 'base') footer.push(bag[kind] ? `还剩 ${bag[kind]} 个${PACKS[kind].name}` : '')
    if (all) {
      const left = Object.values(bag).reduce((a, b) => a + b, 0)
      if (left) footer.push(`卡包里还有 ${left} 个包，再发 #全部开包`)
    }

    if (single) {
      const r = results[0]
      const tips = r.tip ? [`这一包${r.tip}！`] : []
      await this.sendCard(r, [...tips, ...notes, ...footer])
    } else {
      await this.sendBatch(results, [...notes, ...footer])
    }
  }

  // 开完后的按钮（只在 QQBot 上显示）
  async nextButtons () {
    const uid = this.e.user_id
    const cfg = getConfig()
    const limit = Number(cfg.dailyLimit) || 3
    const free = cfg.masterNoLimit && this.e.isMaster
    const bag = await getBag(uid)
    return afterOpenButtons({
      dailyLeft: free ? 1 : limit - await dailyUsed(uid),
      bagNames: PACK_KEYS.filter(k => bag[k]).map(k => PACKS[k].name),
      signed: (await getUser(uid))?.sign === today()
    })
  }

  async sendCard ({ person, kind }, lines) {
    const text = lines.filter(Boolean).join('\n')
    const img = await render('card', cardView(person, {
      owner: ownerName(this.e),
      time: Date.now(),
      pack: kind === 'base' ? '' : PACKS[kind].name
    }), this.e.user_id)
    const msg = img
      ? imageWithText(this.e, img, text)
      : `${cardText(person)}${text ? '\n—— ' + text.replace(/\n/g, '\n—— ') : ''}`
    await this.reply(withButtons(this.e, msg, ...await this.nextButtons()))
  }

  // 多包拼成一张图，稀有度高的在前
  async sendBatch (results, lines) {
    const text = lines.filter(Boolean).join('\n')
    const sorted = [...results].sort((a, b) => b.rarity - a.rarity)
    const counts = RARITIES.map((t, i) => ({ key: t.key, name: t.name, n: results.filter(r => r.rarity === i).length })).filter(c => c.n)
    const img = await render('multi', {
      owner: ownerName(this.e),
      total: results.length,
      counts,
      cards: sorted.map(r => miniView(r.person, r.kind === 'base' ? '' : PACKS[r.kind].name))
    }, this.e.user_id)
    const msg = img
      ? imageWithText(this.e, img, text)
      : [
          `一共开了 ${results.length} 包：`,
          ...sorted.map(r => `【${r.person.rarityName}】${r.person.name} · ${r.person.era} · ${r.person.place} · ${r.person.job}　编号 ${r.person.id}`),
          text
        ].filter(Boolean).join('\n')
    await this.reply(withButtons(this.e, msg, ...await this.nextButtons()))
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
    const buttons = [[page < pages ? button('下一页', `#卡册${page + 1}`) : null, button('开包', '#开包'), button('卡包', '#卡包')].filter(Boolean)]
    if (img) {
      await this.reply(withButtons(this.e, img, ...buttons))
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
    await this.reply(withButtons(this.e, img || cardText(p), [button('卡册', '#卡册'), button('开包', '#开包')]))
    return true
  }
}
