import { RARITIES } from '../model/data.js'
import { getConfig } from '../model/config.js'
import { getBag, dailyUsed, today } from '../model/store.js'
import { render } from '../model/render.js'
import { PACKS, PACK_KEYS, packListText } from '../model/packs.js'
import { PITY, MAX_LEVEL, levelOf, levelWeights, weightRates } from '../model/level.js'
import { ACHIEVEMENTS } from '../model/achieve.js'
import { loadUser, signIn, achievementState, prepare } from '../model/game.js'
import { withLock } from '../model/lock.js'
import { withButtons, button } from '../model/buttons.js'

const ownerName = e => e.sender?.card || e.sender?.nickname || '旅人'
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
        { reg: '^#?开包成就$', fnc: 'achieve' }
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
    const limit = Number(getConfig().dailyLimit) || 3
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
      dailyLeft: Math.max(0, limit - await dailyUsed(uid)),
      limit,
      signed: user.sign === today(),
      rates: RARITIES.map((t, i) => ({ key: t.key, name: t.name, rate: rates[i] >= 1 ? rates[i].toFixed(2) : rates[i] >= 0.1 ? rates[i].toFixed(3) : rates[i].toFixed(4) })),
      pity: [2, 3, 4].map(t => ({
        key: RARITIES[t].key,
        name: RARITIES[t].name,
        cur: user[`p${t}`],
        goal: PITY[t],
        pct: pct(user[`p${t}`], PITY[t])
      })),
      packs: PACK_KEYS.filter(k => bag[k]).map(k => ({ key: k, name: PACKS[k].name, n: bag[k] })),
      packTotal: Object.values(bag).reduce((a, b) => a + b, 0)
    }
    await this.reply('正在打开卡包…')
    const img = await render('profile', data, uid)
    // 卡包里的包各一个按钮（最多 3 个），再加签到、成就
    const packButtons = data.packs.slice(0, 3).map(p => button(`开${p.name}`, `#开${p.name}`))
    const buttons = [
      packButtons,
      [data.packTotal > 1 ? button('全部开完', '#全部开包') : null, data.signed ? null : button('签到领包', '#开包签到'), button('成就', '#开包成就')].filter(Boolean)
    ]
    if (img) {
      await this.reply(withButtons(this.e, img, ...buttons))
      return true
    }
    await this.reply([
      `【${data.owner}】Lv${data.lv}${data.max ? '（满级）' : `　经验 ${data.cur}/${data.need}`}`,
      `今日还剩 ${data.dailyLeft} 包　${data.signed ? '今天已签到' : '今天还没签到'}`,
      `保底：${data.pity.map(p => `${p.name} ${p.cur}/${p.goal}`).join('　')}`,
      data.packs.length ? `卡包：${data.packs.map(p => `${p.name}×${p.n}`).join('、')}` : '卡包是空的'
    ].join('\n'))
    return true
  }

  async sign () {
    await this.prepare()
    const uid = this.e.user_id
    await withLock(uid, async () => {
      const kind = await signIn(uid)
      if (!kind) {
        await this.reply('今天已经签过到了，明天再来吧')
        return
      }
      await this.reply(withButtons(this.e, `签到成功，获得【${PACKS[kind].name}】\n发送 #开${PACKS[kind].name} 打开`,
        [button(`开${PACKS[kind].name}`, `#开${PACKS[kind].name}`), button('卡包', '#卡包')]))
    }, () => this.reply('稍等一下，上一包还没开完'))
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
