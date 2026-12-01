import { exec } from 'node:child_process'
import { PLUGIN_ROOT, PLUGIN_NAME } from '../model/path.js'

const RESTART_KEY = 'Yz:billion:restart'

const run = (cmd, options = {}) => new Promise(resolve => {
  exec(cmd, { cwd: PLUGIN_ROOT, ...options }, (error, stdout, stderr) => {
    resolve({ error, stdout: String(stdout).trim(), stderr: String(stderr).trim() })
  })
})

let updating = false
let restartChecked = false

export class BillionUpdate extends plugin {
  constructor () {
    super({
      name: '众生图鉴-更新',
      dsc: '插件更新与重启',
      event: 'message',
      priority: 10,
      rule: [
        { reg: '^#?(开包|众生图鉴|billion)(强制)?更新$', fnc: 'update' }
      ]
    })
    // 插件每条消息都会重新实例化，重启后的检查只做一次
    if (!restartChecked) {
      restartChecked = true
      this.checkRestart()
    }
  }

  // 重启后告诉发起更新的人
  async checkRestart () {
    try {
      const raw = await redis.get(RESTART_KEY)
      if (!raw) return
      await redis.del(RESTART_KEY)
      const info = JSON.parse(raw)
      // 延迟发送，等协议端连上
      setTimeout(async () => {
        try {
          const bot = Bot[info.self_id] || Bot
          const target = info.isGroup ? bot.pickGroup(info.id) : bot.pickUser(info.id)
          await target.sendMsg(`[众生图鉴] 重启完成，已是最新版本（${info.commit}）`)
        } catch (err) {
          logger.error(`[众生图鉴] 重启通知发送失败：${err.message}`)
        }
      }, 10000)
    } catch (err) {
      logger.error(`[众生图鉴] 重启检查失败：${err.message}`)
    }
  }

  async update () {
    if (!this.e.isMaster) {
      await this.reply('只有主人可以更新插件')
      return true
    }
    if (updating) {
      await this.reply('正在更新中，请稍等')
      return true
    }
    updating = true
    const force = this.e.msg.includes('强制')
    try {
      await this.reply(`[众生图鉴] 开始${force ? '强制' : ''}更新…`)
      const oldCommit = await this.commit()

      // 强制更新：放弃本地对代码的改动（config.yaml 不受影响）
      const ret = force
        ? await run('git fetch && git reset --hard @{u}')
        : await run('git pull')
      if (ret.error) {
        const err = (ret.stderr || ret.error.message).split('\n').slice(-5).join('\n')
        await this.reply(`更新失败：\n${err}${force ? '' : '\n\n本地改过代码可发 #开包强制更新'}`)
        return true
      }

      const newCommit = await this.commit()
      if (oldCommit === newCommit) {
        await this.reply(`[众生图鉴] 已是最新版本\n最后更新：${await this.commitTime()}`)
        return true
      }

      const msgs = [
        `[众生图鉴] 更新完成 ${oldCommit} → ${newCommit}`,
        `提交时间：${await this.commitTime()}`
      ]
      const log = await this.log(oldCommit, newCommit)
      if (log) msgs.push(`更新内容：\n${log}`)

      // 依赖有变化时安装
      const changed = (await run(`git diff --name-only ${oldCommit} ${newCommit}`)).stdout
      if (/(^|\n)package\.json/.test(changed)) {
        await this.reply('检测到依赖变化，正在执行 pnpm install…')
        const install = await run('pnpm install', { timeout: 120000 })
        msgs.push(install.error ? `依赖安装失败，请手动检查：\n${install.stderr.slice(-300)}` : '依赖已更新')
      }

      // 没有 PM2 守护时退出不会被拉起，只提示手动重启
      if (process.env.pm_id === undefined) {
        msgs.push('当前不是 PM2 运行，请手动重启后生效')
        await this.reply(msgs.join('\n'))
        return true
      }

      // QQBot 不能主动发消息，重启后不通知
      const isQQBot = this.e.bot?.adapter?.id === 'QQBot'
      if (!isQQBot) {
        await redis.set(RESTART_KEY, JSON.stringify({
          self_id: this.e.self_id,
          isGroup: !!this.e.isGroup,
          id: this.e.isGroup ? this.e.group_id : this.e.user_id,
          commit: newCommit
        }), { EX: 600 })
      }
      msgs.push(isQQBot ? '即将重启，稍后发 #开包帮助 确认' : '即将重启…')
      await this.reply(msgs.join('\n'))
      setTimeout(() => {
        logger.mark(`[${PLUGIN_NAME}] 更新完成，重启中`)
        process.exit(0)
      }, 3000)
    } catch (err) {
      logger.error(`[众生图鉴] 更新出错：${err}`)
      await this.reply(`更新出错：${err.message}`)
    } finally {
      updating = false
    }
    return true
  }

  async commit () {
    return (await run('git rev-parse --short HEAD')).stdout
  }

  async commitTime () {
    return (await run('git log -1 --pretty=%cd --date=format:"%F %T"')).stdout || '未知'
  }

  async log (from, to) {
    const { stdout } = await run(`git log ${from}..${to} --pretty=format:"%h %s" -n 20`)
    return stdout
  }
}
