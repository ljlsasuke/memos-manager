import type { MemosClient } from './memos-client'
import type { FlomoMedia, FlomoNote, FlomoParseResult } from './parser'

import { MemosApiError } from './memos-client'
import { flomoTimeToIso } from './time'

export interface ImportFlomoOptions {
  client: MemosClient
  /** flomo 本地时间所在时区相对 UTC 的分钟偏移，东八区 = 480；默认取当前系统时区 */
  timezoneOffsetMinutes?: number
  visibility?: string
  onProgress?: (done: number, total: number) => void
  /** 每条笔记处理完成（成功或失败）时回调，可用于记账本 */
  onNote?: (note: FlomoNote, result: ImportedNote) => void | Promise<void>
  /** 返回 true 时停止处理后续笔记（已写入的保留） */
  shouldCancel?: () => boolean
}

export interface ImportedAttachment {
  kind: FlomoMedia['kind']
  filename: string
  name?: string
  error?: string
}

export interface ImportedNote {
  index: number
  timestamp: string
  createTime: string
  memoName?: string
  attachments: ImportedAttachment[]
  errors: string[]
  /** 本条从开始到回调时的耗时毫秒（不含账本写入） */
  elapsedMs?: number
}

export interface ImportFlomoResult {
  total: number
  created: number
  failed: number
  notes: ImportedNote[]
  warnings: string[]
}

function basename(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

/** 把正文与语音转写拼成最终 Memo 的 Markdown */
export function buildMemoContent(note: FlomoNote): string {
  const parts = [note.content.trim()]
  for (const media of note.media) {
    const transcript = media.kind === 'audio' ? media.transcript?.trim() : ''
    if (!transcript) continue
    const quoted = transcript
      .split('\n')
      .map((line) => (line ? `> ${line}` : '>'))
      .join('\n')
    parts.push(`> **语音转写**\n${quoted}`)
  }
  return parts.filter(Boolean).join('\n\n')
}

function isAuthFailure(err: unknown): boolean {
  return err instanceof MemosApiError && (err.status === 401 || err.status === 403)
}

/** 把已解析的 flomo 笔记逐条写入 Memos：创建 memo（保留原时间）→ 上传图片/语音附件 */
export async function importFlomoToMemos(
  parsed: FlomoParseResult,
  options: ImportFlomoOptions,
): Promise<ImportFlomoResult> {
  const { client } = options
  const results: ImportedNote[] = []
  let created = 0
  let failed = 0
  const warnings = [...parsed.warnings]

  for (let i = 0; i < parsed.notes.length; i++) {
    if (options.shouldCancel?.()) break
    const noteStart = Date.now()
    const note = parsed.notes[i]!
    const createTime = flomoTimeToIso(note.timestamp, options.timezoneOffsetMinutes)
    const entry: ImportedNote = {
      index: i,
      timestamp: note.timestamp,
      createTime,
      attachments: [],
      errors: [],
    }

    try {
      const memo = await client.createMemo({
        content: buildMemoContent(note),
        createTime,
        visibility: options.visibility,
      })
      entry.memoName = memo.name
      created++
    } catch (err) {
      failed++
      entry.errors.push((err as Error).message)
      entry.elapsedMs = Date.now() - noteStart
      results.push(entry)
      await options.onNote?.(note, entry)
      if (isAuthFailure(err)) throw err
      options.onProgress?.(i + 1, parsed.notes.length)
      continue
    }

    for (const media of note.media) {
      // 附件上传也可能耗时较长（大文件/限流重试），取消检查不能只在笔记间做
      if (options.shouldCancel?.()) break
      const attachment: ImportedAttachment = {
        kind: media.kind,
        filename: media.entry ? basename(media.entry) : media.reference,
      }
      const bytes = media.entry ? parsed.files.get(media.entry) : undefined
      if (!media.entry || !bytes) {
        attachment.error = '压缩包中缺少该附件'
        entry.attachments.push(attachment)
        continue
      }
      try {
        const uploaded = await client.uploadAttachment({
          filename: attachment.filename,
          type: media.mime,
          bytes,
          memo: entry.memoName,
        })
        attachment.name = uploaded.name
      } catch (err) {
        attachment.error = (err as Error).message
        entry.errors.push(`${attachment.filename} 上传失败：${attachment.error}`)
        if (isAuthFailure(err)) {
          results.push(entry)
          throw err
        }
      }
      entry.attachments.push(attachment)
    }

    results.push(entry)
    entry.elapsedMs = Date.now() - noteStart
    await options.onNote?.(note, entry)
    options.onProgress?.(i + 1, parsed.notes.length)
  }

  return { total: parsed.notes.length, created, failed, notes: results, warnings }
}
