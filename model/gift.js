// 赠送卡片：#送卡 编号 生成口令，对方 #收卡 口令 领取；SnowLuma 上也可以直接 @ 对方
// 每人每周（周一开始）最多送出 1 张、收下 1 张，按成功交付计；口令 24 小时有效，过期作废，卡一直留在送的人手里
import { periodKey, findCard, getCard, listFav, removeCard, receiveCard } from './store.js'

const PREFIX = 'Yz:billion'
const GIFT_TTL = 24 * 3600
const WEEK_TTL = 8 * 86400
const CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

const giftKey = code => `${PREFIX}:gift:${code}`
const byKey = uid => `${PREFIX}:giftby:${uid}`
const weekKey = (type, uid) => `${PREFIX}:gift${type}:${uid}:${periodKey('week')}`

export const normalizeCode = code => String(code || '').trim().toUpperCase()

export async function weekStatus (uid) {
  return {
    sent: !!await redis.get(weekKey('send', uid)),
    received: !!await redis.get(weekKey('recv', uid))
  }
}

// 当前还没被领走的赠送：{ code, id, seq } 或 null
export async function pendingGift (uid) {
  const code = await redis.get(byKey(uid))
  if (!code) return null
  const raw = await redis.get(giftKey(code))
  if (!raw) {
    await redis.del(byKey(uid))
    return null
  }
  return { code, ...JSON.parse(raw) }
}

function makeCode () {
  let s = ''
  for (let i = 0; i < 6; i++) s += CHARS[Math.floor(Math.random() * CHARS.length)]
  return s
}

// 送卡前的检查，通过返回 { card }，否则返回 { error }
async function checkSend (uid, no) {
  if ((await weekStatus(uid)).sent) return { error: '你这周已经送出过一张卡了，下周一再来' }
  const card = await findCard(uid, no)
  if (!card) return { error: '你的卡册里没有这张卡，编号可以在 #卡册 里看' }
  if ((await listFav(uid)).has(String(card.id))) return { error: `${card.seq} 号在收藏夹里，先 #取消收藏 ${card.seq} 再送` }
  return { card }
}

// 生成口令：返回 { code, card } 或 { error }
export async function createGift (uid, no, fromName) {
  const pending = await pendingGift(uid)
  if (pending) return { error: `你还有一张卡在等人领（口令 ${pending.code}），发送 #取消送卡 撤回后再送` }
  const { card, error } = await checkSend(uid, no)
  if (error) return { error }
  let code = makeCode()
  for (let i = 0; i < 5 && await redis.get(giftKey(code)); i++) code = makeCode()
  await redis.set(giftKey(code), JSON.stringify({ from: String(uid), fromName, id: card.id, seq: card.seq }), { EX: GIFT_TTL })
  await redis.set(byKey(uid), code, { EX: GIFT_TTL })
  return { code, card }
}

export async function cancelGift (uid) {
  const pending = await pendingGift(uid)
  if (!pending) return null
  await redis.del(giftKey(pending.code))
  await redis.del(byKey(uid))
  return pending
}

// 交付：从送的人那里拿掉，给收的人，记下两边本周的次数
async function transfer (from, fromName, to, card) {
  await removeCard(from, card.id)
  const seq = await receiveCard(to, card.id, card, fromName)
  await redis.set(weekKey('send', from), '1', { EX: WEEK_TTL })
  await redis.set(weekKey('recv', to), '1', { EX: WEEK_TTL })
  return seq
}

// 用口令领取：返回 { card, seq, fromName } 或 { error }
export async function claimGift (uid, code) {
  code = normalizeCode(code)
  const raw = await redis.get(giftKey(code))
  if (!raw) return { error: '口令不对，或者已经被领走、过期了' }
  const gift = JSON.parse(raw)
  if (gift.from === String(uid)) return { error: '不能领自己送的卡，发送 #取消送卡 可以撤回' }
  if ((await weekStatus(uid)).received) return { error: '你这周已经收过一张卡了，下周一再来' }
  // 同时有两个人领时只有一个能删掉口令
  if (!await redis.del(giftKey(code))) return { error: '口令已经被别人领走了' }
  await redis.del(byKey(gift.from))
  const card = await getCard(gift.from, gift.id)
  if (!card) return { error: '这张卡已经不在对方的卡册里了' }
  if ((await weekStatus(gift.from)).sent) return { error: '对方这周已经送出过卡了' }
  const seq = await transfer(gift.from, gift.fromName, uid, { id: gift.id, ...card })
  return { card: { id: gift.id, ...card }, seq, fromName: gift.fromName }
}

// 直接送给某人（SnowLuma 上 @ 对方）：返回 { card, seq } 或 { error }
export async function giveDirect (uid, fromName, to, no) {
  if (String(to) === String(uid)) return { error: '不能送给自己' }
  if (await pendingGift(uid)) return { error: '你还有一张卡在等人领，发送 #取消送卡 撤回后再送' }
  const { card, error } = await checkSend(uid, no)
  if (error) return { error }
  if ((await weekStatus(to)).received) return { error: '对方这周已经收过一张卡了' }
  const seq = await transfer(uid, fromName, to, card)
  return { card, seq }
}
