// 同一个人的开包、签到排队执行，避免连发时保底和卡包计数出错
const busy = new Set()

export async function withLock (uid, fn, onBusy) {
  if (busy.has(uid)) return onBusy?.()
  busy.add(uid)
  try {
    return await fn()
  } finally {
    busy.delete(uid)
  }
}
