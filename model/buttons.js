// QQBot 按钮：只在官方机器人上加，SnowLuma 等协议端原样返回
// 按钮写法同 QQBot-Plugin 的 segment.button：callback 点击后以点击者身份发送该指令，input 填入输入框
export const isQQBot = e => e?.bot?.adapter?.id === 'QQBot'

const B = (text, callback) => ({ text, callback })

// 图片后面跟文字：QQBot 会合成一条图文消息，电脑版 QQ 把文字排在图片右边，前面加换行让它换到图片下面
export const imageWithText = (e, img, text) => text ? [img, isQQBot(e) ? `\n${text}` : text] : img

// msg 后面接上按钮，rows 为若干行，每行若干按钮
export function withButtons (e, msg, ...rows) {
  const list = Array.isArray(msg) ? msg : [msg]
  rows = rows.filter(r => r?.length)
  if (!isQQBot(e) || typeof segment?.button !== 'function' || !rows.length) return msg
  return [...list, segment.button(...rows)]
}

// 开包后的按钮：今天还有每日包就“再开一包”，否则开卡包里的包或签到
// bagNames：卡包里还有的包名，如 ['稀有包', '欧洲包']
// favId：单开时给这张卡一个“收藏”按钮
export function afterOpenButtons ({ dailyLeft, bagNames = [], signed, favId = null }) {
  const first = []
  if (dailyLeft > 0) first.push(B('再开一包', '#开包'), dailyLeft > 1 || bagNames.length ? B('全部开完', '#全部开包') : null)
  else if (bagNames.length) first.push(B(`开${bagNames[0]}`, `#开${bagNames[0]}`), B('全部开完', '#全部开包'))
  else if (!signed) first.push(B('签到领包', '#开包签到'))
  if (favId) first.push(B('收藏', `#收藏 ${favId}`))
  return [first.filter(Boolean), [B('卡册', '#卡册'), B('卡包', '#卡包'), B('成就', '#开包成就')]]
}

export { B as button }
