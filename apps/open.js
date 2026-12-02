import { yearText } from '../model/person.js'
import { RARITIES, REGIONS } from '../model/data.js'
import { cardText } from '../model/card.js'
import { getConfig } from '../model/config.js'
import { useDaily, dailyUsed, findCard, listCards, getBag, takePack, getUser, today, listFav, addFav, delFav, setReveal, getReveal } from '../model/store.js'
import { render } from '../model/render.js'
import { cardView, rowView, miniView, livedText } from '../model/view.js'
import { PACKS, PACK_KEYS, findPack, rollDailyPack, packListText, cardsOf } from '../model/packs.js'
import { openPack, personOf, prepare } from '../model/game.js'
import { withLock } from '../model/lock.js'
import { tuning, oddsChange } from '../model/level.js'
import { withButtons, afterOpenButtons, button, imageWithText, isQQBot } from '../model/buttons.js'

const PAGE_SIZE = 15
const PACK_NAMES = Object.values(PACKS).map(p => p.name.replace(/包$/, '')).join('|')
const ALL_REG = /^#?(全部开包|开包全部|一键开包|开全部包?)$/

// “#开包” “#开稀有包” “#开包 稀有包 x5” “#开包3” “#全部开包” -> { kind, count, all }
function parseOpen (msg) {
  const max = tuning().maxBatch
  if (ALL_REG.test(msg)) return { kind: null, count: max, all: true }
  const m = msg.match(/^#?开(?:包\s*)?(.*?)\s*(?:[x×*]\s*)?(\d*)\s*[包个]?$/)
  if (!m) return null
  const kind = m[1] ? findPack(m[1]) : 'base'
  if (!kind) return null
  const count = Math.min(max, Math.max(1, Number(m[2]) || 1))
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

// 卡册筛选：稀有度、名人、性别、地区、所在地、朝代或时代
function albumFilter (text) {
  if (!text) return { label: '', test: () => true }
  const lower = text.toLowerCase()
  const ri = RARITIES.findIndex(t => t.name === text || t.key.toLowerCase() === lower)
  if (ri >= 0) return { label: RARITIES[ri].name, test: p => p.rarity === ri }
  if (text === '名人') return { label: '名人', test: p => !!p.famous }
  if (text === '男' || text === '女') return { label: text, test: p => p.sex === text }
  if (Object.values(REGIONS).includes(text)) return { label: text, test: p => p.region === text }
  // 所在地（日本、埃及）或朝代时代（唐、文艺复兴、江户时代）
  return { label: text, test: p => p.place === text || p.era === text || p.era.replace(/时代|时期$/, '') === text }
}

// 多包的提示合成几行：变身、名人、保底、升级、成就
function batchNotes (results) {
  const lines = []
  const changed = results.filter(r => r.tip).map(r => PACKS[r.kind].name)
  if (changed.length === 1) lines.push(`每日包变成了【${changed[0]}】！`)
  else if (changed.length) lines.push(`每日包变身：${changed.join('、')}`)
  const famous = results.filter(r => r.famous).map(r => r.famous)
  if (famous.length) lines.push(`抽到历史名人：${famous.join('、')}！`)
  const pity = results.filter(r => r.pity).map(r => r.pity)
  if (pity.length) lines.push(`触发保底：${pity.join('、')}`)
  const level = Math.max(0, ...results.map(r => r.level))
  if (level) {
    const from = Math.min(...results.filter(r => r.level).map(r => r.levelFrom))
    lines.push(`升到 Lv${level}！获得 ${packListText(results.flatMap(r => r.levelPacks))}`, oddsChange(from, level))
  }
  const achieved = results.flatMap(r => r.achieved)
  if (achieved.length) {
    lines.push(`达成成就：${achieved.map(a => a.name).join('、')}，获得 ${packListText(achieved.flatMap(a => a.reward))}`)
  }
  return lines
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
        // #卡册 / #卡册2 / #卡册 传说 / #卡册 名人2 …（排行另有指令）
        { reg: '^#?(下一张|下张)$', fnc: 'next' },
        { reg: '^#?(我的)?卡册(?!排行)\\s*[^\\d\\s]*\\s*\\d*$', fnc: 'album' },
        { reg: '^#?卡片\\s*\\d+$', fnc: 'detail' },
        // “#收藏 编号”收藏一张卡；收藏夹必须带“夹”字（#收藏夹2 是第 2 页），或者 #我的收藏
        { reg: '^#?(取消)?收藏\\s*\\d+$', fnc: 'fav' },
        { reg: '^#?(我的)?收藏夹\\s*\\d{0,3}$|^#?我的收藏$', fnc: 'favAlbum' }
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

  // 先排好要开的包：每日包（有几率变身）+ 卡包里的包，最多 maxBatch 个
  async openMany ({ kind, count, all }) {
    const uid = this.e.user_id
    const cfg = getConfig()
    const limit = Number(cfg.dailyLimit) || 3
    const free = cfg.masterNoLimit && this.e.isMaster
    const want = all ? tuning().maxBatch : count
    const plan = []
    let packs = 0

    if (all || kind === 'base') {
      // “全部开包”时主人不限次数也只开剩余的每日包，避免无限开
      const dailyWant = all && free ? 0 : want
      for (let i = 0; i < dailyWant; i++) {
        if (!free && await useDaily(uid, limit) === false) break
        // 每日包变成大洲包、主题包时一次出多张
        const k = rollDailyPack()
        const n = packs++
        for (let j = 0; j < cardsOf(k); j++) plan.push({ kind: k, pack: n, index: j, tip: j || k === 'base' ? '' : `变成了【${PACKS[k].name}】` })
      }
    }
    if (all || kind !== 'base') {
      // 一包多张：按包数计，但总张数不超过上限（指定开 1 包时，再多张也开）
      const max = tuning().maxBatch
      let taken = 0
      for (const k of all ? PACK_KEYS.filter(x => x !== 'base') : [kind]) {
        const size = cardsOf(k)
        while ((all || taken < count) && (plan.length + size <= max || plan.length === 0) && await takePack(uid, k)) {
          const n = packs++
          for (let i = 0; i < size; i++) plan.push({ kind: k, pack: n, index: i, tip: '' })
          taken++
        }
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
    // 只开了 1 包（可能是一包多张）时显示包名
    const onePack = packs === 1 ? PACKS[plan[0].kind] : null
    await this.reply(onePack
      ? `${plan[0].kind === 'base' ? '' : onePack.name}开包中…`
      : `一口气开 ${packs} 包，共 ${plan.length} 张卡…`)

    const results = []
    for (const p of plan) results.push({ ...await openPack(uid, p.kind, p.index), tip: p.tip })
    const notes = results.length === 1 ? results[0].notes : batchNotes(results)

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
    } else if (onePack) {
      // 一包多张：先发第一张，#下一张 逐张查看，升级、成就等提示放到最后一张
      const tip = results[0].tip ? `这一包${results[0].tip}！` : ''
      await setReveal(uid, { name: onePack.name, seqs: results.map(r => r.seq), index: 0, tip, lines: [...batchNotes(results).filter(l => !l.startsWith('每日包')), ...footer] })
      await this.showReveal()
    } else {
      await this.sendBatch(results, [...notes, ...footer], onePack ? onePack.name : '')
    }
  }

  async next () {
    const reveal = await getReveal(this.e.user_id)
    if (!reveal || reveal.index >= reveal.seqs.length - 1) {
      await this.reply(withButtons(this.e, '没有还没看的卡了，发送 #开包 开新的一包', ...await this.nextButtons()))
      return true
    }
    reveal.index++
    await setReveal(this.e.user_id, reveal)
    await this.showReveal(reveal)
    return true
  }

  // 一包多张：展示当前这一张
  async showReveal (reveal = null) {
    reveal ??= await getReveal(this.e.user_id)
    const { name, seqs, index } = reveal
    const card = await findCard(this.e.user_id, String(seqs[index]))
    if (!card) return
    const last = index === seqs.length - 1
    const person = personOf(card)
    const head = `${name} 第 ${index + 1}/${seqs.length} 张`
    const lines = [index === 0 ? reveal.tip : '', head]
    if (last) lines.push('这包开完了', ...reveal.lines)
    else if (!isQQBot(this.e)) lines.push('发送 #下一张 继续')
    const text = lines.filter(Boolean).join('\n')
    const img = await render('card', cardView(person, { owner: ownerName(this.e), time: card.time, pack: name }), this.e.user_id)
    const msg = img ? imageWithText(this.e, img, text) : `${cardText(person)}\n—— ${text.replace(/\n/g, '\n—— ')}`
    const buttons = last
      ? await this.nextButtons(card.seq)
      : [[button('下一张', '#下一张'), button('收藏', `#收藏 ${card.seq}`)]]
    await this.reply(withButtons(this.e, msg, ...buttons))
  }

  // 开完后的按钮（只在 QQBot 上显示）
  async nextButtons (favId = null) {
    const uid = this.e.user_id
    const cfg = getConfig()
    const limit = Number(cfg.dailyLimit) || 3
    const free = cfg.masterNoLimit && this.e.isMaster
    const bag = await getBag(uid)
    return afterOpenButtons({
      dailyLeft: free ? 1 : limit - await dailyUsed(uid),
      bagNames: PACK_KEYS.filter(k => bag[k]).map(k => PACKS[k].name),
      signed: (await getUser(uid))?.sign === today(),
      favId
    })
  }

  async sendCard ({ person, kind, seq }, lines) {
    const text = lines.filter(Boolean).join('\n')
    const img = await render('card', cardView(person, {
      owner: ownerName(this.e),
      time: Date.now(),
      pack: kind === 'base' ? '' : PACKS[kind].name
    }), this.e.user_id)
    const msg = img
      ? imageWithText(this.e, img, text)
      : `${cardText(person)}${text ? '\n—— ' + text.replace(/\n/g, '\n—— ') : ''}`
    await this.reply(withButtons(this.e, msg, ...await this.nextButtons(seq)))
  }

  // 多包拼成一张图，稀有度高的在前
  // packName：只开了一包时的包名，图上显示“欧洲包 · 3 张”
  async sendBatch (results, lines, packName = '') {
    const text = lines.filter(Boolean).join('\n')
    const sorted = [...results].sort((a, b) => b.rarity - a.rarity)
    const counts = RARITIES.map((t, i) => ({ key: t.key, name: t.name, n: results.filter(r => r.rarity === i).length })).filter(c => c.n)
    const img = await render('multi', {
      owner: ownerName(this.e),
      total: results.length,
      packName,
      counts,
      cards: sorted.map(r => miniView(r.person, r.kind === 'base' ? '' : PACKS[r.kind].name))
    }, this.e.user_id)
    const msg = img
      ? imageWithText(this.e, img, text)
      : [
          `一共开了 ${results.length} 包：`,
          ...sorted.map(r => `【${r.person.rarityName}】${r.person.name} · ${r.person.era} · ${r.person.place} · ${r.person.job}　编号 ${r.seq}`),
          text
        ].filter(Boolean).join('\n')
    await this.reply(withButtons(this.e, msg, ...await this.nextButtons()))
  }

  async album () {
    await this.prepare()
    const rest = this.e.msg.replace(/^#?(我的)?卡册/, '').trim()
    const page = Number(rest.match(/\d+$/)?.[0] || 1)
    await this.showAlbum(false, rest.replace(/\d+$/, '').trim(), page)
    return true
  }

  async favAlbum () {
    await this.prepare()
    await this.showAlbum(true, '', Number(this.e.msg.match(/\d+$/)?.[0] || 1))
    return true
  }

  // 卡册 / 收藏夹：稀有度高的在前，同稀有度按最强一项排，再按获得时间
  async showAlbum (favOnly, filterText = '', page = 1) {
    const favs = await listFav(this.e.user_id)
    let cards = await listCards(this.e.user_id)
    if (favOnly) cards = cards.filter(c => favs.has(String(c.id)))
    if (!cards.length) {
      await this.reply(favOnly ? '收藏夹是空的，发送 #收藏 编号 收藏一张卡' : '卡册还是空的，发送 #开包 抽第一张吧')
      return
    }
    const filter = albumFilter(filterText)
    const cmd = favOnly ? '#收藏夹' : filter.label ? `#卡册 ${filter.label}` : '#卡册'
    const sorted = cards.map(c => ({ ...c, p: personOf(c) }))
      .filter(c => filter.test(c.p))
      .sort((a, b) => b.rarity - a.rarity || a.p.attrs[a.p.best].p - b.p.attrs[b.p.best].p || b.time - a.time)
    if (!sorted.length) {
      await this.reply(`卡册里没有「${filter.label}」的卡\n可以按稀有度（传说）、名人、男/女、地区（欧洲）、所在地（日本）、朝代（唐）筛选`)
      return
    }
    cards = sorted
    const people = sorted.map(c => c.p)
    const pages = Math.ceil(people.length / PAGE_SIZE)
    if (page < 1 || page > pages) {
      await this.reply(`${favOnly ? '收藏夹' : filter.label ? `「${filter.label}」` : '卡册'}只有 ${pages} 页`)
      return
    }

    const oldest = people.reduce((a, b) => b.year < a.year ? b : a)
    const longest = people.reduce((a, b) => b.life > a.life ? b : a)
    const newest = people.reduce((a, b) => b.year > a.year ? b : a)
    const owner = ownerName(this.e)
    const data = {
      title: favOnly ? `${owner}的收藏夹` : `${owner}的卡册${filter.label ? ' · ' + filter.label : ''}`,
      cmd,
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
      rows: people.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(p => ({ ...rowView(p), fav: favs.has(String(p.id)) })),
      page,
      pages
    }
    await this.reply(favOnly ? '正在翻开收藏夹…' : '正在翻开卡册…')
    const img = await render('album', data, this.e.user_id)
    const buttons = [[
      page < pages ? button('下一页', `${cmd}${page + 1}`) : null,
      favOnly ? button('卡册', '#卡册') : button('收藏夹', '#收藏夹'),
      button('开包', '#开包'),
      button('卡包', '#卡包')
    ].filter(Boolean)]
    if (img) {
      await this.reply(withButtons(this.e, img, ...buttons))
      return
    }
    await this.reply([
      `【${data.title}】共 ${cards.length} 张`,
      data.counts.map(c => `${c.name} ${c.n}`).join('　'),
      ...data.rows.map(r => `${r.fav ? '★' : ''}【${r.rarityName}】${r.name}　编号 ${r.id}`),
      pages > 1 ? `第 ${page}/${pages} 页，发送 ${cmd}${page + 1} 翻页` : '',
      '发送 #卡片 编号 查看详情'
    ].filter(Boolean).join('\n'))
  }

  // #收藏 编号 / #取消收藏 编号
  async fav () {
    await this.prepare()
    const uid = this.e.user_id
    const cancel = this.e.msg.includes('取消')
    const card = await findCard(uid, this.e.msg.match(/\d+/)[0])
    if (!card) {
      await this.reply('你的卡册里没有这张卡，编号可以在 #卡册 里看')
      return true
    }
    const { id, seq } = card
    const name = personOf(card).name
    const favs = await listFav(uid)
    if (cancel) {
      if (!favs.has(String(id))) await this.reply(`【${name}】本来就不在收藏夹里`)
      else {
        await delFav(uid, id)
        await this.reply(withButtons(this.e, `已取消收藏 ${seq} 号【${name}】`, [button('收藏夹', '#收藏夹'), button('卡册', '#卡册')]))
      }
      return true
    }
    if (favs.has(String(id))) {
      await this.reply(`【${name}】已经在收藏夹里了`)
      return true
    }
    await addFav(uid, id)
    await this.reply(withButtons(this.e, `已收藏 ${seq} 号【${name}】，共收藏 ${favs.size + 1} 张\n发送 #收藏夹 查看`,
      [button('收藏夹', '#收藏夹'), button('取消收藏', `#取消收藏 ${seq}`)]))
    return true
  }

  async detail () {
    await this.prepare()
    const card = await findCard(this.e.user_id, this.e.msg.match(/\d+/)[0])
    if (!card) {
      await this.reply('你的卡册里没有这张卡，编号可以在 #卡册 里看')
      return true
    }
    await this.reply('正在取出卡片…')
    const { id, seq } = card
    const p = personOf(card)
    const fav = (await listFav(this.e.user_id)).has(String(id))
    const img = await render('card', cardView(p, {
      owner: ownerName(this.e),
      time: card.time,
      pack: card.pack === 'base' ? '' : PACKS[card.pack]?.name,
      talentLimit: 6,
      fav
    }), this.e.user_id)
    await this.reply(withButtons(this.e, img || `${fav ? '★ ' : ''}${cardText(p)}`, [
      fav ? button('取消收藏', `#取消收藏 ${seq}`) : button('收藏', `#收藏 ${seq}`),
      button('卡册', '#卡册'),
      button('开包', '#开包')
    ]))
    return true
  }
}
