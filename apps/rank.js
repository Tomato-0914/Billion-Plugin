import { RARITIES } from '../model/data.js'
import { render } from '../model/render.js'
import { CARD_EXP, levelOf } from '../model/level.js'
import { listCards, getUser, groupMembers, memberName, isMerged } from '../model/store.js'
import { prepare } from '../model/game.js'
import { withButtons, button } from '../model/buttons.js'

const TOP = 10

export class BillionRank extends plugin {
  constructor () {
    super({
      name: '众生图鉴-排行',
      dsc: '群内收藏排行',
      event: 'message',
      priority: 500,
      rule: [
        { reg: '^#?(开包|卡册|众生图鉴)排行(榜)?$', fnc: 'rank' }
      ]
    })
  }

  async rank () {
    if (!this.e.isGroup) {
      await this.reply('排行只能在群里看')
      return true
    }
    await prepare(this.e)
    const rows = []
    for (const uid of await groupMembers(this.e.group_id)) {
      // 绑定 QQ 后已并入 QQ 号的旧 openid 不再单独上榜
      if (await isMerged(uid)) continue
      const cards = await listCards(uid)
      if (!cards.length) continue
      const tiers = [0, 0, 0, 0, 0]
      for (const c of cards) tiers[c.rarity]++
      const user = await getUser(uid)
      rows.push({
        uid,
        name: await memberName(uid) || '旅人',
        // 收藏分：每张卡按稀有度计分，同开卡经验
        score: cards.reduce((sum, c) => sum + CARD_EXP[c.rarity], 0),
        total: cards.length,
        ur: tiers[4],
        ssr: tiers[3],
        famous: new Set(cards.filter(c => c.famous).map(c => c.famous)).size,
        lv: levelOf(user?.exp || 0).lv
      })
    }
    if (!rows.length) {
      await this.reply('这个群还没有人开过包，发送 #开包 试试')
      return true
    }
    rows.sort((a, b) => b.score - a.score || b.ur - a.ur || b.total - a.total)
    rows.forEach((r, i) => { r.no = i + 1 })
    const me = rows.find(r => r.uid === String(this.e.user_id))
    const data = {
      total: rows.length,
      rows: rows.slice(0, TOP),
      me: me && me.no > TOP ? me : null,
      scoreNote: RARITIES.map((t, i) => `${t.name} ${CARD_EXP[i]}`).join(' · ')
    }
    await this.reply('正在统计排行…')
    const img = await render('rank', data, this.e.group_id)
    if (img) {
      await this.reply(withButtons(this.e, img, [button('开包', '#开包'), button('卡册', '#卡册')]))
      return true
    }
    const line = r => `${r.no}. ${r.name}　${r.score} 分　${r.total} 张　神话 ${r.ur}`
    await this.reply(['【众生图鉴 · 群排行】', ...data.rows.map(line), ...(data.me ? ['……', line(data.me)] : [])].join('\n'))
    return true
  }
}
