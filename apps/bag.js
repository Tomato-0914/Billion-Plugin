import { RARITIES } from '../model/data.js'
import { getConfig } from '../model/config.js'
import { getBag, today } from '../model/store.js'
import { render } from '../model/render.js'
import { PACKS, PACK_KEYS, packListText, themeOfDay, signRewards } from '../model/packs.js'
import { tuning, MAX_LEVEL, levelOf, levelWeights, weightRates } from '../model/level.js'
import { ACHIEVEMENTS } from '../model/achieve.js'
import { loadUser, signIn, achievementState, prepare, packsLeft } from '../model/game.js'
import { withLock } from '../model/lock.js'
import { withButtons, button } from '../model/buttons.js'

const ownerName = e => e.sender?.card || e.sender?.nickname || '旅人'
// 签到能领什么
function signNote (user) {
  const R = signRewards()
  const daily = R.daily.map(([k, n]) => k === 'base' ? `基础包×${n}` : null).filter(Boolean)
  const region = R.daily.find(([k]) => k !== 'base')
  const parts = [`每天签到：${[...daily, region ? `每个大洲包×${region[1]}` : '', '今日主题包'].filter(Boolean).join('、')}`]
  if (R.gold) parts.push(`每周第一次：黄金包×${R.gold}`)
  if (R.myth) parts.push(`每月第一次：神话包×${R.myth}${user.mythSign > 0 ? '（上次签到送的还没开，开了才能领新的）' : ''}`)
  return parts.join('；')
}

const pct = (a, b) => b ? Math.min(100, a / b * 100).toFixed(1) : '100'

export class BillionBag extends plugin {
  constructor () {
    super({
      name: '众生图鉴-卡包',
      dsc: '卡包、等级、保底、签到、成就',
      event: 'message',
      priority: 500,
      rule: [
        { reg: '^#?(我的)?卡包$|^#?开包信息$', fnc: 'bag' },
        { reg: '^#?开包签到$', fnc: 'sign' },
        { reg: '^#?开包成就$', fnc: 'achieve' },
        { reg: '^#?(今日|今天的?)主题包?$', fnc: 'theme' }
      ]
    })
  }

  async prepare () {
    const n = await prepare(this.e)
    if (n) await this.reply(`已把你绑定 QQ 前在官方机器人上的 ${n} 张卡和卡包并入卡册`)
  }

  async bag () {
    await this.prepare()
    const uid = this.e.user_id
    const user = await loadUser(uid)
    const bag = await getBag(uid)
    const left = await packsLeft(uid)
    const level = levelOf(user.exp)
    const rates = weightRates(levelWeights(level.lv))
    const data = {
      owner: ownerName(this.e),
      lv: level.lv,
      max: level.max,
      cur: level.cur,
      need: level.need,
      expPct: level.max ? '100' : pct(level.cur, level.need),
      // 下一级的史诗、传说、神话几率，让人知道升级能涨多少
      next: level.lv < MAX_LEVEL
        ? weightRates(levelWeights(level.lv + 1)).slice(2).map((x, i) => `${RARITIES[i + 2].name} ${x.toFixed(i ? 4 : 3)}%`).join(' · ')
        : '',
      draws: user.draws,
      baseLeft: left.base.total,
      signNote: signNote(user),
      signed: user.sign === today(),
      rates: RARITIES.map((t, i) => ({ key: t.key, name: t.name, rate: rates[i] >= 1 ? rates[i].toFixed(2) : rates[i] >= 0.1 ? rates[i].toFixed(3) : rates[i].toFixed(4) })),
      pity: [2, 3, 4].map(t => ({
        key: RARITIES[t].key,
        name: RARITIES[t].name,
        cur: user[`p${t}`],
        goal: tuning().pity[t],
        pct: pct(user[`p${t}`], tuning().pity[t])
      })),
      packs: PACK_KEYS.filter(k => bag[k]).map(k => ({ key: k, name: PACKS[k].name, n: bag[k] })),
      packTotal: Object.values(bag).reduce((a, b) => a + b, 0)
    }
    // 按钮：卡包里能开的包
    await this.reply('正在打开卡包…')
    const img = await render('profile', data, uid)
    const canOpen = PACK_KEYS.filter(k => left[k].total)
    const buttons = [
      canOpen.slice(0, 3).map(k => button(`开${PACKS[k].name}`, `#开${PACKS[k].name}`)),
      [canOpen.length ? button('全部开完', '#全部开包') : null, data.signed ? null : button('签到领包', '#开包签到'), button('成就', '#开包成就')].filter(Boolean)
    ]
    if (img) {
      await this.reply(withButtons(this.e, img, ...buttons))
      return true
    }
    await this.reply([
      `【${data.owner}】Lv${data.lv}${data.max ? '（满级）' : `　经验 ${data.cur}/${data.need}`}`,
      data.signed ? '今天已签到' : '今天还没签到，发送 #开包签到 领取今天的卡包',
      data.signNote,
      `保底：${data.pity.map(p => `${p.name} ${p.cur}/${p.goal}`).join('　')}`,
      data.packs.length ? `卡包：${data.packs.map(p => `${p.name}×${p.n}`).join('、')}` : '卡包是空的'
    ].join('\n'))
    return true
  }

  async sign () {
    await this.prepare()
    const uid = this.e.user_id
    await withLock(uid, async () => {
      const res = await signIn(uid)
      if (!res) {
        await this.reply('今天已经签过到了，明天再来吧')
        return
      }
      const theme = PACKS[res.theme]
      const lines = [
        '签到成功，获得：',
        packListText(res.packs.filter(k => k !== res.theme && k !== res.extra)),
        `今日主题包【${theme.name}】（${theme.desc}）`
      ]
      if (res.extra) lines.push(`额外获得【${PACKS[res.extra].name}】`)
      if (res.mythHeld) lines.push('本月的神话包要先把上次签到送的神话包开掉才能领')
      lines.push('发送 #全部开包 一口气开完，或 #卡包 查看')
      await this.reply(withButtons(this.e, lines.join('\n'),
        [button('全部开完', '#全部开包'), button(`开${theme.name}`, `#开${theme.name}`), button('卡包', '#卡包')]))
    }, () => this.reply('稍等一下，上一包还没开完'))
    return true
  }

  async theme () {
    const t = PACKS[themeOfDay()]
    const next = PACKS[themeOfDay(1)]
    const has = (await getBag(this.e.user_id))[themeOfDay()]
    await this.reply(withButtons(this.e, [
      `今日主题包：【${t.name}】${t.desc}，至少稀有`,
      '每天签到必得一个，基础包也有几率变成它',
      `明天换成：【${next.name}】`
    ].join('\n'), [has ? button(`开${t.name}`, `#开${t.name}`) : button('签到领包', '#开包签到'), button('卡包', '#卡包')]))
    return true
  }

  async achieve () {
    await this.prepare()
    const uid = this.e.user_id
    const user = await loadUser(uid)
    const { stats, achieved } = await achievementState(uid, user)
    const groups = []
    for (const a of ACHIEVEMENTS) {
      let g = groups.find(x => x.title === a.group)
      if (!g) groups.push(g = { title: a.group, list: [] })
      const cur = Math.min(a.value(stats), a.goal)
      g.list.push({
        name: a.name,
        desc: a.desc,
        done: achieved.has(a.id),
        progress: a.goal > 1 ? `${cur}/${a.goal}` : '',
        pct: pct(cur, a.goal),
        reward: packListText(a.reward)
      })
    }
    const data = { owner: ownerName(this.e), done: achieved.size, total: ACHIEVEMENTS.length, groups }
    await this.reply('正在整理成就…')
    const img = await render('achieve', data, uid)
    if (img) {
      await this.reply(withButtons(this.e, img, [button('开包', '#开包'), button('卡包', '#卡包')]))
      return true
    }
    await this.reply([
      `【成就】${data.done}/${data.total}`,
      ...groups.flatMap(g => g.list.map(a => `${a.done ? '✔' : '□'} ${a.name}：${a.desc}${a.progress && !a.done ? `（${a.progress}）` : ''}`))
    ].join('\n'))
    return true
  }
}
