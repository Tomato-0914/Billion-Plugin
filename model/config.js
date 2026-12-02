import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../config')

const isObj = v => v && typeof v === 'object' && !Array.isArray(v)
const merge = (a, b) => {
  const out = { ...a }
  for (const [k, v] of Object.entries(b || {})) out[k] = isObj(v) && isObj(a[k]) ? merge(a[k], v) : v
  return out
}

let cache = null
let cacheKey = ''

// 读 default.yaml，再用 config.yaml 覆盖（只写想改的项即可）；文件改了自动重新读，不用重启
export function getConfig () {
  const files = ['default.yaml', 'config.yaml'].map(f => path.join(dir, f))
  const key = files.map(f => { try { return fs.statSync(f).mtimeMs } catch { return 0 } }).join('|')
  if (cache && key === cacheKey) return cache
  const read = file => {
    try {
      return YAML.parse(fs.readFileSync(file, 'utf8')) || {}
    } catch (err) {
      if (err.code !== 'ENOENT') globalThis.logger?.error(`[众生图鉴] 读取 ${path.basename(file)} 失败：${err.message}`)
      return {}
    }
  }
  cache = merge(read(files[0]), read(files[1]))
  cacheKey = key
  return cache
}

// ---- 启动时生成、补全 config.yaml ----
// 没有 config.yaml：由 default.yaml 复制（去掉 #! 开头的说明行）
// 已有：默认配置变了才把新增的项补进去，保留用户的值和注释；用户删掉的项在默认配置不变时不会再补回来
const DEF_KEY = 'Yz:billion:config:default'

// base：配置目录（测试时传入临时目录）
export async function initConfig (base = dir) {
  const defPath = path.join(base, 'default.yaml')
  const cfgPath = path.join(base, 'config.yaml')
  const defText = fs.readFileSync(defPath, 'utf8')
  const log = globalThis.logger || console
  if (!fs.existsSync(cfgPath)) {
    fs.writeFileSync(cfgPath, defText.split('\n').filter(l => !l.startsWith('#!')).join('\n'), 'utf8')
    log.info('[众生图鉴] 已生成配置文件 config/config.yaml')
    await globalThis.redis?.set(DEF_KEY, defText)
    return 'created'
  }
  if (globalThis.redis && await redis.get(DEF_KEY) === defText) return 'unchanged'

  const userDoc = YAML.parseDocument(fs.readFileSync(cfgPath, 'utf8'))
  const defDoc = YAML.parseDocument(defText)
  if (userDoc.errors.length) {
    log.error(`[众生图鉴] config.yaml 格式有误，未自动补全：${userDoc.errors[0].message}`)
    return 'error'
  }
  const added = []
  const fill = (user, def, prefix) => {
    for (const item of def.items) {
      const key = item.key?.value
      if (key === undefined) continue
      const mine = user.items.find(i => i.key?.value === key)
      if (!mine) {
        user.items.push(item)
        added.push(prefix + key)
      } else if (YAML.isMap(item.value) && YAML.isMap(mine.value)) {
        fill(mine.value, item.value, `${prefix}${key}.`)
      }
    }
  }
  if (YAML.isMap(userDoc.contents) && YAML.isMap(defDoc.contents)) fill(userDoc.contents, defDoc.contents, '')
  else if (!userDoc.contents) userDoc.contents = defDoc.contents
  if (added.length) {
    fs.writeFileSync(cfgPath, userDoc.toString(), 'utf8')
    log.info(`[众生图鉴] config.yaml 补充了新配置项：${added.join('、')}`)
  }
  await globalThis.redis?.set(DEF_KEY, defText)
  return added.length ? 'merged' : 'unchanged'
}
