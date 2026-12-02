// 配置文件生成与补全：node tests/config.js
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { mockRedis } from './mock-redis.js'

globalThis.redis = mockRedis()
globalThis.logger = { info () {}, error () {} }
const { initConfig } = await import('../model/config.js')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'billion-cfg-'))
const def = path.join(dir, 'default.yaml')
const cfg = path.join(dir, 'config.yaml')
fs.copyFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../config/default.yaml'), def)

// 首次：生成 config.yaml，去掉 #! 说明行
assert.equal(await initConfig(dir), 'created')
const created = fs.readFileSync(cfg, 'utf8')
assert.ok(!created.includes('#!') && created.includes('dailyLimit: 3'))

// 用户改值、删掉一项；默认配置没变：不动用户文件
fs.writeFileSync(cfg, created.replace('dailyLimit: 3', 'dailyLimit: 5  # 我改的').replace(/\n# #前世[^\n]*\nfunCooldown: 10\n?/, '\n'))
const edited = fs.readFileSync(cfg, 'utf8')
assert.equal(await initConfig(dir), 'unchanged')
assert.equal(fs.readFileSync(cfg, 'utf8'), edited)

// 默认配置新增了项：补进来，保留用户的值和注释
fs.appendFileSync(def, '\n# 新功能开关\nnewFeature: true\n')
fs.writeFileSync(def, fs.readFileSync(def, 'utf8').replace('  myth: 400 # 神话', '  myth: 400 # 神话\n  extra: 7'))
assert.equal(await initConfig(dir), 'merged')
const merged = fs.readFileSync(cfg, 'utf8')
assert.match(merged, /dailyLimit: 5 +# 我改的/, '用户的值或注释没了')
assert.ok(merged.includes('newFeature: true') && merged.includes('# 新功能开关'), '新项没补进来')
assert.match(merged, /pity:[\s\S]*extra: 7/, '嵌套的新项没补进来')
assert.equal(await initConfig(dir), 'unchanged')

// 写坏了：不覆盖
fs.writeFileSync(cfg, 'dailyLimit: [1, 2\n')
fs.appendFileSync(def, 'another: 1\n')
assert.equal(await initConfig(dir), 'error')
assert.equal(fs.readFileSync(cfg, 'utf8'), 'dailyLimit: [1, 2\n')

fs.rmSync(dir, { recursive: true })
console.log('全部通过')
