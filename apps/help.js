import { getConfig } from '../model/config.js'
import { render } from '../model/render.js'
import { rarityList } from '../model/view.js'
import { tuning, MAX_LEVEL } from '../model/level.js'
import { withButtons, button } from '../model/buttons.js'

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
    const a = getConfig().signReward || {}
    const groups = [{
      title: '开包与收藏',
      list: [
        { cmd: '#开包', desc: '开一个基础包，有几率变成特殊包' },
        { cmd: '#开稀有包', desc: '一包多张时 #下一张 逐张看' },
        { cmd: '#全部开包', desc: '能开的包一口气开完' },
        { cmd: '#卡册', desc: '#卡册2 翻页，#卡册 传说 / 名人 / 唐 筛选' },
        { cmd: '#卡片 编号', desc: '查看自己的某张卡' },
        { cmd: '#收藏 编号', desc: '给卡加星，#收藏夹 单独看' },
        { cmd: '#名人图鉴', desc: '名人收集进度，#名人图鉴 世界' }
      ]
    }, {
      title: '养成',
      list: [
        { cmd: '#卡包', desc: '等级、当前几率、保底进度、卡包' },
        { cmd: '#开包签到', desc: '领取今天的卡包' },
        { cmd: '#今日主题', desc: '今天轮到哪个主题包' },
        { cmd: '#开包成就', desc: '成就进度，达成送卡包' },
        { cmd: '#开包排行', desc: '本群收藏排行' }
      ]
    }, {
      title: '送卡（每人每周收发各 1 张）',
      list: [
        { cmd: '#送卡 编号', desc: '生成口令发给对方' },
        { cmd: '#收卡 口令', desc: '领取别人送的卡' },
        { cmd: '#取消送卡', desc: '撤回还没被领走的' },
        { cmd: '#送卡记录', desc: '本周还能不能送、收' }
      ]
    }, {
      title: '娱乐（不进卡册）',
      list: [
        { cmd: '#前世 名字', desc: '同一个名字永远是同一个前世' },
        { cmd: '#同名 名字', desc: '找一个历史上和你同名的人' }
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
      allowance: `每天签到领 ${a.base ?? 10} 个基础包、每个大洲包各 ${a.region ?? 1} 个和今日主题包，每周第一次签到送黄金包，每月第一次送神话包`,
      groups,
      rarities: rarityList(),
      grades: ['E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'EX'],
      maxLevel: MAX_LEVEL,
      pity2: tuning().pity[2],
      pity3: tuning().pity[3],
      pity4: tuning().pity[4]
    }, this.e.isMaster ? 'master' : 'help')
    if (img) {
      await this.reply(withButtons(this.e, img,
        [button('开包', '#开包'), button('全部开完', '#全部开包'), button('签到', '#开包签到')],
        [button('卡册', '#卡册'), button('卡包', '#卡包'), button('成就', '#开包成就')],
        [button('排行', '#开包排行'), { text: '测前世', input: '#前世 ' }, { text: '找同名', input: '#同名 ' }]))
      return true
    }
    await this.reply([
      '【众生图鉴】从人类历史上出生过的一千多亿人里，随机抽出一个人',
      ...groups.flatMap(g => g.list.map(c => `${c.cmd}　${c.desc}`)),
      '稀有度：普通 / 稀有 / 史诗 / 传说 / 神话，等级越高越容易出稀有卡',
      `保底：${tuning().pity[2]} 包史诗，${tuning().pity[3]} 包传说，${tuning().pity[4]} 包神话`,
      '能力评级：E D C B A S SS SSS EX'
    ].join('\n'))
    return true
  }
}
