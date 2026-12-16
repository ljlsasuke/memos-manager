/** flomo 导出的本地时间（无时区）转 ISO UTC 字符串 */

const TIMESTAMP_RE = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/

/**
 * @param timestamp flomo 导出的 `YYYY-MM-DD HH:mm:ss`
 * @param offsetMinutes 该本地时间所在时区相对 UTC 的偏移（分钟，东八区为 480）
 */
export function flomoTimeToIso(timestamp: string, offsetMinutes = -new Date().getTimezoneOffset()): string {
  const match = TIMESTAMP_RE.exec(timestamp)
  if (!match) throw new Error(`无效的 flomo 时间：${timestamp}`)
  const [, year, month, day, hour, minute, second] = match
  const utcMs =
    Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second)) -
    offsetMinutes * 60_000
  if (!Number.isFinite(utcMs)) throw new Error(`无效的 flomo 时间：${timestamp}`)
  return new Date(utcMs).toISOString().replace('.000Z', 'Z')
}
