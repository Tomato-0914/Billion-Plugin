import path from 'node:path'
import { PLUGIN_ROOT } from './path.js'

const RES = path.join(PLUGIN_ROOT, 'resources').replace(/\\/g, '/') + '/'
let puppeteer = null

// 用 Yunzai 自带的 puppeteer 渲染 resources/{name}/{name}.html，失败返回 null，由调用方降级为文字
export async function render (name, data, saveId = name) {
  try {
    puppeteer ??= (await import('../../../lib/puppeteer/puppeteer.js')).default
    const img = await puppeteer.screenshot(`billion-${name}`, {
      tplFile: `${RES}${name}/${name}.html`,
      saveId: String(saveId).replace(/[^\w-]/g, '_'),
      imgType: 'jpeg',
      quality: 92,
      resPath: RES,
      ...data
    })
    return img || null
  } catch (err) {
    logger.error(`[众生图鉴] 渲染 ${name} 失败：${err.message}`)
    return null
  }
}
