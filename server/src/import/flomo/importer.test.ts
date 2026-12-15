import { afterEach, describe, expect, test } from 'bun:test'
import { strToU8, zipSync } from 'fflate'

import { importFlomoToMemos } from './importer'
import { MemosClient } from './memos-client'
import { parseFlomoZip } from './parser'

const HTML = `<!doctype html>
<html><body>
  <div class="memos">
    <div class="memo">
      <div class="time">2026-12-01 09:30:00</div>
      <div class="content"><p>第一条 <strong>纯文本</strong> #测试</p></div>
      <div class="files"></div>
    </div>
    <div class="memo">
      <div class="time">2026-12-02 20:15:30</div>
      <div class="content"><p>第二条带图和语音 #灵感</p></div>
      <div class="files"><img src="file/photo.png"></div>
      <div class="audio-player">
        <audio><source src="file/voice.m4a" type="audio/mp4"></audio>
        <div class="audio-player__content">这是语音转文字<br>第二行</div>
      </div>
    </div>
  </div>
</body></html>`

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
const M4A = new Uint8Array([0x66, 0x74, 0x79, 0x70, 9, 8, 7])

function fakeZip(): Uint8Array {
  return zipSync({
    'index.html': strToU8(HTML),
    'file/photo.png': PNG,
    'file/voice.m4a': M4A,
  })
}

let server: ReturnType<typeof Bun.serve> | undefined

afterEach(() => {
  server?.stop(true)
  server = undefined
})

function startFakeMemos() {
  const memos: Array<Record<string, unknown>> = []
  const attachments: Array<Record<string, unknown>> = []
  let memoSeq = 0
  let attachmentSeq = 0

  server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(req) {
      const url = new URL(req.url)
      const body = (await req.json()) as Record<string, unknown>
      if (url.pathname === '/api/memos') {
        memoSeq++
        memos.push(body)
        return Response.json({ name: `memos/${memoSeq}` })
      }
      if (url.pathname === '/api/attachments') {
        attachmentSeq++
        attachments.push(body)
        return Response.json({ name: `attachments/${attachmentSeq}` })
      }
      return Response.json({ message: 'not found' }, { status: 404 })
    },
  })

  return { memos, attachments, baseUrl: `http://127.0.0.1:${server.port}` }
}

describe('importFlomoToMemos', () => {
  test('假数据端到端：保留时间、上传图片和语音并把转写写进正文', async () => {
    const fake = startFakeMemos()
    const parsed = parseFlomoZip(fakeZip())
    const client = new MemosClient({ baseUrl: fake.baseUrl, token: 'secret-token' })
    const progress: Array<[number, number]> = []

    const result = await importFlomoToMemos(parsed, {
      client,
      timezoneOffsetMinutes: 480,
      onProgress: (done, total) => progress.push([done, total]),
    })

    expect(result.total).toBe(2)
    expect(result.created).toBe(2)
    expect(result.failed).toBe(0)
    expect(progress).toEqual([
      [1, 2],
      [2, 2],
    ])

    expect(fake.memos).toHaveLength(2)
    expect(fake.memos[0]).toEqual({
      content: '第一条 **纯文本** #测试',
      visibility: 'PRIVATE',
      createTime: '2026-12-01T01:30:00Z',
    })
    expect(fake.memos[1]).toEqual({
      content: ['第二条带图和语音 #灵感', '> **语音转写**\n> 这是语音转文字\n> 第二行'].join('\n\n'),
      visibility: 'PRIVATE',
      createTime: '2026-12-02T12:15:30Z',
    })

    expect(fake.attachments).toHaveLength(2)
    const audio = fake.attachments.find((a) => a.filename === 'voice.m4a')
    const image = fake.attachments.find((a) => a.filename === 'photo.png')
    expect(audio).toEqual({
      filename: 'voice.m4a',
      type: 'audio/mp4',
      content: Buffer.from(M4A).toString('base64'),
      memo: 'memos/2',
    })
    expect(image).toEqual({
      filename: 'photo.png',
      type: 'image/png',
      content: Buffer.from(PNG).toString('base64'),
      memo: 'memos/2',
    })

    const second = result.notes[1]
    expect(second?.memoName).toBe('memos/2')
    expect(second?.attachments.map((a) => a.name)).toEqual(['attachments/1', 'attachments/2'])
    expect(second?.errors).toEqual([])
  })

  test('缺少附件时记录错误但 memo 仍创建', async () => {
    const fake = startFakeMemos()
    const html = `<div class="memo">
      <div class="time">2026-12-05 08:00:00</div>
      <div class="content"><p>图丢了</p></div>
      <div class="files"><img src="file/nope.png"></div>
    </div>`
    const parsed = parseFlomoZip(zipSync({ 'index.html': strToU8(html) }))
    const client = new MemosClient({ baseUrl: fake.baseUrl, token: 'secret-token' })

    const result = await importFlomoToMemos(parsed, { client, timezoneOffsetMinutes: 480 })

    expect(result.created).toBe(1)
    expect(fake.memos).toHaveLength(1)
    expect(fake.attachments).toHaveLength(0)
    expect(result.notes[0]?.attachments[0]).toMatchObject({
      filename: 'file/nope.png',
      error: '压缩包中缺少该附件',
    })
  })
})
