import { getConfig } from '../model/config.js'
import { render } from '../model/render.js'
import { rarityList } from '../model/view.js'

export class BillionHelp extends plugin {
  constructor () {
    super({
      name: '众生图鉴-帮助',
      dsc: '众生图鉴指令说明',
      event: 'message',
      priority: 500,
      rule: [
        { reg: '^#?(开包|众生图鉴)(帮助|说明|菜单)$', fnc: 'help' }
      ]
    })
  }

  async help () {
    const limit = Number(getConfig().dailyLimit) || 3
    const groups = [{
      title: '开包与收藏',
      list: [
        { cmd: '#开包', desc: `开一包，每天 ${limit} 包` },
        { cmd: '#卡册', desc: '看收集情况，#卡册2 翻页' },
        { cmd: '#卡片 编号', desc: '查看自己的某张卡' },
        { cmd: '#开包帮助', desc: '就是这张图' }
      ]
    }]
    if (this.e.isMaster) {
      groups.push({
        title: '主人',
        list: [
          { cmd: '#开包更新', desc: '拉取更新并重启' },
          { cmd: '#开包强制更新', desc: '放弃本地改动后更新' }
        ]
      })
    }
    const img = await render('help', {
      limit,
      groups,
      rarities: rarityList(),
      grades: ['E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'EX']
    }, this.e.isMaster ? 'master' : 'help')
    if (img) {
      await this.reply(img)
      return true
    }
    await this.reply([
      '【众生图鉴】从人类历史上出生过的一千多亿人里，随机抽出一个人',
      ...groups.flatMap(g => g.list.map(c => `${c.cmd}　${c.desc}`)),
      '稀有度：普通 / 稀有 / 史诗 / 传说 / 神话',
      '能力评级：E D C B A S SS SSS EX'
    ].join('\n'))
    return true
  }
}
