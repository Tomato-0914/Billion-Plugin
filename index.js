import fs from 'node:fs'
import path from 'node:path'
import { PLUGIN_ROOT } from './model/path.js'
import { initConfig } from './model/config.js'

// 首次启动生成 config.yaml，之后补全新增的配置项
try {
  await initConfig()
} catch (err) {
  logger.error(`[众生图鉴] 初始化配置失败：${err.message}`)
}

const files = fs.readdirSync(path.join(PLUGIN_ROOT, 'apps')).filter(file => file.endsWith('.js'))

let ret = []
files.forEach(file => ret.push(import(`./apps/${file}`)))
ret = await Promise.allSettled(ret)

const apps = {}
for (const i in files) {
  const name = files[i].replace('.js', '')
  if (ret[i].status !== 'fulfilled') {
    logger.error(`[众生图鉴] 载入错误：${logger.red(name)}`)
    logger.error(ret[i].reason)
    continue
  }
  apps[name] = ret[i].value[Object.keys(ret[i].value)[0]]
}

logger.info('[众生图鉴] 加载完成')

export { apps }
