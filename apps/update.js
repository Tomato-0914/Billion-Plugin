import { exec } from 'node:child_process'
import { PLUGIN_ROOT, PLUGIN_NAME } from '../model/path.js'

const run = (cmd, options = {}) => new Promise(resolve => {
  exec(cmd, { cwd: PLUGIN_ROOT, ...options }, (error, stdout, stderr) => {
    resolve({ error, stdout: String(stdout).trim(), stderr: String(stderr).trim() })
  })
})

let updating = false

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

      // 依赖有变化时安装（只看 dependencies，改脚本之类不用装）
      if (await this.depsChanged(oldCommit, newCommit)) {
        await this.reply('检测到依赖变化，正在执行 pnpm install…')
        const install = await run('pnpm install', { timeout: 120000 })
        msgs.push(install.error ? `依赖安装失败，请手动检查：\n${install.stderr.slice(-300)}` : '依赖已更新')
      }

      await this.reply(msgs.join('\n'))
      if (!await this.restart()) await this.reply('请手动重启后生效')
    } catch (err) {
      logger.error(`[众生图鉴] 更新出错：${err}`)
      await this.reply(`更新出错：${err.message}`)
    } finally {
      updating = false
    }
    return true
  }

  // 用 Yunzai 自带的重启（会发“开始重启，本次运行时间”和“重启成功”），找不到时再自己处理
  async restart () {
    try {
      const { Restart } = await import('../../other/restart.js')
      if (typeof Restart === 'function') {
        // 不等待：重启时进程会退出，restart() 不一定返回
        Promise.resolve(new Restart(this.e).restart()).catch(err => logger.error(`[众生图鉴] 重启失败：${err.message}`))
        return true
      }
    } catch (err) {
      logger.warn(`[众生图鉴] 没找到 Yunzai 的重启模块：${err.message}`)
    }
    if (process.env.pm_id !== undefined) {
      await this.reply('当前由 PM2 运行，3 秒后退出进程由 PM2 拉起')
      setTimeout(() => {
        logger.mark(`[${PLUGIN_NAME}] 更新完成，重启中`)
        process.exit(0)
      }, 3000)
      return true
    }
    return false
  }

  async depsChanged (from, to) {
    const deps = async rev => {
      const { stdout, error } = await run(`git show ${rev}:package.json`)
      if (error) return ''
      try {
        const pkg = JSON.parse(stdout)
        return JSON.stringify([pkg.dependencies || {}, pkg.devDependencies || {}])
      } catch {
        return ''
      }
    }
    return await deps(from) !== await deps(to)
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
