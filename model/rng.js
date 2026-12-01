// 由编号确定的随机数：同一个编号永远生成同一个人
export function makeRng (seed) {
  let a = seed % 4294967296 >>> 0
  let b = Math.floor(seed / 4294967296) >>> 0
  let c = 0x9e3779b9
  let d = 0x85ebca6b ^ a
  const next = () => {
    const t0 = (a + b) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = (c << 21) | (c >>> 11)
    d = (d + 1) | 0
    const t = (t0 + d) | 0
    c = (c + t) | 0
    return (t >>> 0) / 4294967296
  }
  for (let i = 0; i < 15; i++) next()
  return next
}

// 按权重选一项：list 为 [值, 权重] 数组
export function pickWeighted (r, list) {
  let total = 0
  for (const [, w] of list) total += w
  let x = r() * total
  for (const [v, w] of list) {
    x -= w
    if (x < 0) return v
  }
  return list[list.length - 1][0]
}

export const pick = (r, arr) => arr[Math.floor(r() * arr.length)]

// 新卡编号：48 位随机整数
export const newId = () => Math.floor(Math.random() * 2 ** 48)
