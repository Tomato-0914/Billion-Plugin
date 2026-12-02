import { RARITIES } from '../model/data.js'
import { render } from '../model/render.js'
import { FAMOUS } from '../model/famous.js'
import { listCards, getBag } from '../model/store.js'
import { prepare } from '../model/game.js'
import { withButtons, button } from '../model/buttons.js'

// 名人图鉴：中国、世界两页，按出生年份排列
// 成吉思汗、忽必烈（蒙古高原）按习惯放在中国页
const isChina = f => f.region === 'cn' || f.place === '蒙古高原'
const PAGES = {
  中国: isChina,
  世界: f => !isChina(f)
}

export class BillionDex extends plugin {
  constructor () {
    super({
      name: '众生图鉴-名人图鉴',
      dsc: '名人收集进度',
      event: 'message',
      priority: 500,
      rule: [
        { reg: '^#?名人图鉴\\s*(中国|世界|外国|国外)?$', fnc: 'dex' }
      ]
    })
  }

  async dex () {
    await prepare(this.e)
    const page = /世界|外国|国外/.test(this.e.msg) ? '世界' : '中国'
    const owned = {}
    for (const c of await listCards(this.e.user_id)) if (c.famous) owned[c.famous] = (owned[c.famous] || 0) + 1

    const list = FAMOUS.filter(PAGES[page]).sort((a, b) => a.year - b.year)
    const cells = list.map(f => ({
      got: !!owned[f.key],
      name: owned[f.key] ? f.name : '？？？',
      n: owned[f.key] || 0,
      hint: `${f.era} · ${f.job}`,
      key: RARITIES[f.rarity].key
    }))
    const all = FAMOUS.filter(f => owned[f.key]).length
    const data = {
      page,
      got: cells.filter(c => c.got).length,
      total: cells.length,
      all,
      allTotal: FAMOUS.length,
      pct: (cells.filter(c => c.got).length / cells.length * 100).toFixed(1),
      other: page === '中国' ? '世界' : '中国',
      cells
    }
    await this.reply('正在翻开名人图鉴…')
    const img = await render('dex', data, this.e.user_id)
    const bag = await getBag(this.e.user_id)
    const buttons = [[
      button(`看${data.other}`, `#名人图鉴 ${data.other}`),
      bag.famous ? button('开名人包', '#开名人包') : null,
      button('卡册', '#卡册')
    ].filter(Boolean)]
    if (img) {
      await this.reply(withButtons(this.e, img, ...buttons))
      return true
    }
    const got = cells.filter(c => c.got)
    await this.reply([
      `【名人图鉴 · ${page}】${data.got}/${data.total}（全部 ${all}/${FAMOUS.length}）`,
      got.length ? got.map(c => c.n > 1 ? `${c.name}×${c.n}` : c.name).join('、') : '还没有收集到这一页的名人',
      `发送 #名人图鉴 ${data.other} 查看另一页`
    ].join('\n'))
    return true
  }
}
