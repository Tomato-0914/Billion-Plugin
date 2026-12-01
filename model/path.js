import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const PLUGIN_NAME = 'Billion-Plugin'
// 插件根目录，跟随实际文件夹，不写死
export const PLUGIN_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
