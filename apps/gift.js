import { cardText } from '../model/card.js'
import { render } from '../model/render.js'
import { cardView } from '../model/view.js'
import { personOf, prepare } from '../model/game.js'
import { withLock } from '../model/lock.js'
import { withButtons, button, isQQBot, imageWithText } from '../model/buttons.js'
import { createGift, claimGift, cancelGift, giveDirect, pendingGift, weekStatus, normalizeCode } from '../model/gift.js'

const ownerName = e => e.sender?.card || e.sender?.nickname || '旅人'

export class BillionGift extends plugin {
  constructor () {
    super({
      name: '众生图鉴-赠送',
      dsc: '把卡片送给别人，每人每周收发各一次',
      event: 'message',
      priority: 500,
      rule: [
        { reg: '^#?(送卡|赠送卡片?)\\s*\\d+', fnc: 'send' },
        { reg: '^#?(收卡|领卡)\\s*[A-Za-z0-9]{6}$', fnc: 'claim' },
        { reg: '^#?(取消送卡|撤回送卡)$', fnc: 'cancel' },
        { reg: '^#?送卡(记录|状态|说明)?$', fnc: 'status' }
      ]
    })
  }

  // 被 @ 的人（不算机器人自己）；QQBot 群里收不到 @ 别人的信息，只用口令
  atTarget () {
    if (isQQBot(this.e)) return null
    const self = String(this.e.self_id)
    const seg = (this.e.message || []).find(m => m.type === 'at' && m.qq && String(m.qq) !== self && m.qq !== 'all')
    return seg?.qq || (this.e.at && String(this.e.at) !== self ? this.e.at : null)
  }

  async cardImage (card, label) {
    const p = personOf(card)
    const img = await render('card', cardView(p, { owner: ownerName(this.e), time: card.time, pack: label }), this.e.user_id)
    return { img, text: cardText(p), name: p.name }
  }

  async send () {
    await prepare(this.e)
    const uid = this.e.user_id
    const no = this.e.msg.match(/\d+/)[0]
    const to = this.atTarget()
    const from = ownerName(this.e)
    await withLock(uid, async () => {
      if (to) {
        const res = await giveDirect(uid, from, to, no)
        if (res.error) return this.reply(res.error)
        const { img, text, name } = await this.cardImage(res.card, `${from} 赠送`)
        const msg = `已把 ${res.card.seq} 号【${name}】送出，对方卡册里是 ${res.seq} 号`
        return this.reply(img ? imageWithText(this.e, img, msg) : `${msg}\n${text}`)
      }
      const res = await createGift(uid, no, from)
      if (res.error) return this.reply(res.error)
      const { img, text, name } = await this.cardImage(res.card, '待领取的礼物')
      const msg = [
        `${res.card.seq} 号【${name}】的送卡口令：${res.code}`,
        `对方发送 #收卡 ${res.code} 领取，24 小时内有效`,
        isQQBot(this.e) ? '点下面的按钮也能领，先到先得' : '在 SnowLuma 上也可以 #送卡 编号 @对方 直接送',
        '每人每周只能送出、收下各 1 张'
      ].join('\n')
      await this.reply(withButtons(this.e, img ? imageWithText(this.e, img, msg) : `${msg}\n${text}`,
        [button('收下这张卡', `#收卡 ${res.code}`), button('取消送卡', '#取消送卡')]))
    }, () => this.reply('稍等一下，上一个操作还没完成'))
    return true
  }

  async claim () {
    await prepare(this.e)
    const uid = this.e.user_id
    const code = normalizeCode(this.e.msg.replace(/^#?(收卡|领卡)\s*/, ''))
    await withLock(uid, async () => {
      const res = await claimGift(uid, code)
      if (res.error) return this.reply(res.error)
      const { img, text, name } = await this.cardImage({ ...res.card, time: Date.now() }, `${res.fromName} 赠送`)
      const msg = `收下了 ${res.fromName} 送的【${name}】，在你的卡册里是 ${res.seq} 号`
      await this.reply(withButtons(this.e, img ? imageWithText(this.e, img, msg) : `${msg}\n${text}`,
        [button('收藏', `#收藏 ${res.seq}`), button('卡册', '#卡册')]))
    }, () => this.reply('稍等一下，上一个操作还没完成'))
    return true
  }

  async cancel () {
    const pending = await cancelGift(this.e.user_id)
    await this.reply(pending ? `已撤回口令 ${pending.code}，${pending.seq} 号卡还在你的卡册里` : '你没有待领取的送卡')
    return true
  }

  async status () {
    const uid = this.e.user_id
    const week = await weekStatus(uid)
    const pending = await pendingGift(uid)
    await this.reply([
      '【送卡】每人每周（周一刷新）送出、收下各 1 张',
      `本周送出：${week.sent ? '已用' : '还可以送 1 张'}`,
      `本周收下：${week.received ? '已用' : '还可以收 1 张'}`,
      pending ? `待领取：口令 ${pending.code}（${pending.seq} 号），#取消送卡 可撤回` : '',
      '用法：#送卡 编号 → 把口令告诉对方 → 对方 #收卡 口令' + (isQQBot(this.e) ? '' : '\n或者 #送卡 编号 @对方 直接送')
    ].filter(Boolean).join('\n'))
    return true
  }
}
