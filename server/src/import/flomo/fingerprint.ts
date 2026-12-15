import { createHash } from 'node:crypto'

import type { FlomoNote } from './parser'

export function sha256Hex(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex')
}

/** 笔记指纹：时间 + 正文 + 媒体类型/转写/内容哈希，用于重复导入去重 */
export function noteFingerprint(note: FlomoNote, files: ReadonlyMap<string, Uint8Array>): string {
  const media = note.media.map((item) => {
    const bytes = item.entry ? files.get(item.entry) : undefined
    return [
      item.kind,
      item.mime,
      item.transcript ?? '',
      item.entry ?? item.reference,
      bytes ? sha256Hex(bytes) : 'missing',
    ].join(':')
  })
  return sha256Hex([note.timestamp, note.content, ...media].join('\n'))
}
