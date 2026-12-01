import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../config')

// 读 default.yaml，再用 config.yaml 覆盖；每次读取，改完不用重启
export function getConfig () {
  const read = file => {
    try {
      return YAML.parse(fs.readFileSync(path.join(dir, file), 'utf8')) || {}
    } catch {
      return {}
    }
  }
  return { ...read('default.yaml'), ...read('config.yaml') }
}
