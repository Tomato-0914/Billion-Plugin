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
