import { getConfig } from '../model/config.js'

// 帮助：目前是文字，之后换成帮助图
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
    const lines = [
      '【众生图鉴】从人类历史上出生过的一千多亿人里，随机抽出一个人',
      `#开包　开一包（每天 ${limit} 包）`,
      '#卡册　看收集情况',
      '#卡片 编号　查看某张卡',
      '稀有度：普通 / 稀有 / 史诗 / 传说 / 神话',
      '能力评级：E D C B A S SS SSS EX'
    ]
    if (this.e.isMaster) lines.push('主人：#开包更新　#开包强制更新')
    await this.reply(lines.join('\n'))
    return true
  }
}
