import path from 'node:path'
import { PLUGIN_ROOT } from './path.js'

const RES = path.join(PLUGIN_ROOT, 'resources')
let puppeteer = null

// 模板里的资源路径：相对于 Yunzai 生成的 temp/html/{name}/{saveId}.html
// 注意不能叫 resPath，Yunzai 渲染前会把 resPath 改成自己的 ./resources/
const pluResPath = name => path.relative(path.join(process.cwd(), 'temp', 'html', name), RES).replace(/\\/g, '/') + '/'

// 用 Yunzai 自带的 puppeteer 渲染 resources/{name}/{name}.html，失败返回 null，由调用方降级为文字
export async function render (name, data, saveId = name) {
  try {
    puppeteer ??= (await import('../../../lib/puppeteer/puppeteer.js')).default
    const img = await puppeteer.screenshot(`billion-${name}`, {
      tplFile: path.join(RES, name, `${name}.html`),
      saveId: String(saveId).replace(/[^\w-]/g, '_'),
      imgType: 'jpeg',
      quality: 92,
      pluResPath: pluResPath(`billion-${name}`),
      ...data
    })
    return img || null
  } catch (err) {
    logger.error(`[众生图鉴] 渲染 ${name} 失败：${err.message}`)
    return null
  }
}
