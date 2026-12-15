import { afterEach, describe, expect, test } from 'bun:test'

import { MemosClient, MemosApiError } from './memos-client'
import { flomoTimeToIso } from './time'

interface CapturedRequest {
  method: string
  path: string
  auth: string | null
  body: Record<string, unknown>
}

let server: ReturnType<typeof Bun.serve> | undefined

afterEach(() => {
  server?.stop(true)
  server = undefined
})

function startFakeMemos(
  options: {
    token?: string
    failFirst?: number
    authFail?: boolean
  } = {},
) {
  const requests: CapturedRequest[] = []
  const token = options.token ?? 'secret-token'
  let counter = 0
  let remainingFailures = options.failFirst ?? 0

  server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(req) {
      const url = new URL(req.url)
      const body = (await req.json()) as Record<string, unknown>
      const auth = req.headers.get('authorization')
      requests.push({ method: req.method, path: url.pathname, auth, body })

      if (options.authFail || auth !== `Bearer ${token}`) {
        return Response.json({ message: 'invalid token' }, { status: 401 })
      }
      if (remainingFailures > 0) {
        remainingFailures--
        return new Response(JSON.stringify({ message: 'rate limited' }), {
          status: 429,
          headers: { 'content-type': 'application/json', 'retry-after': '0' },
        })
      }
      counter++
      if (url.pathname === '/api/memos') {
        return Response.json({ name: `memos/${counter}`, content: body.content })
      }
      if (url.pathname === '/api/attachments') {
        return Response.json({ name: `attachments/${counter}` })
      }
      return Response.json({ message: 'not found' }, { status: 404 })
    },
  })

  return {
    requests,
    baseUrl: `http://127.0.0.1:${server.port}`,
  }
}

describe('flomoTimeToIso', () => {
  test('按给定时区偏移转成 UTC', () => {
    expect(flomoTimeToIso('2026-12-01 09:30:00', 480)).toBe('2026-12-01T01:30:00Z')
    expect(flomoTimeToIso('2026-12-01 00:10:00', 480)).toBe('2026-11-30T16:10:00Z')
  })

  test('无效时间报错', () => {
    expect(() => flomoTimeToIso('2026-12-01', 480)).toThrow('无效的 flomo 时间')
  })
})

describe('MemosClient', () => {
  test('createMemo 发送鉴权头、正文和 createTime', async () => {
    const { baseUrl, requests } = startFakeMemos()
    const client = new MemosClient({ baseUrl, token: 'secret-token' })

    const res = await client.createMemo({
      content: '你好 #标签',
      createTime: '2026-12-01T01:30:00Z',
    })

    expect(res.name).toBe('memos/1')
    expect(requests).toHaveLength(1)
    expect(requests[0]).toEqual({
      method: 'POST',
      path: '/api/memos',
      auth: 'Bearer secret-token',
      body: {
        content: '你好 #标签',
        visibility: 'PRIVATE',
        createTime: '2026-12-01T01:30:00Z',
      },
    })
  })

  test('uploadAttachment 以 base64 上传并关联 memo', async () => {
    const { baseUrl, requests } = startFakeMemos()
    const client = new MemosClient({ baseUrl, token: 'secret-token' })
    const bytes = new Uint8Array([1, 2, 3, 255])

    const res = await client.uploadAttachment({
      filename: 'voice.m4a',
      type: 'audio/mp4',
      bytes,
      memo: 'memos/1',
    })

    expect(res.name).toBe('attachments/1')
    const body = requests[0]?.body
    expect(requests[0]?.path).toBe('/api/attachments')
    expect(body?.filename).toBe('voice.m4a')
    expect(body?.type).toBe('audio/mp4')
    expect(body?.memo).toBe('memos/1')
    expect(body?.content).toBe(Buffer.from(bytes).toString('base64'))
  })

  test('429 时按 Retry-After 重试', async () => {
    const { baseUrl, requests } = startFakeMemos({ failFirst: 1 })
    const sleeps: number[] = []
    const client = new MemosClient({
      baseUrl,
      token: 'secret-token',
      sleep: async (ms) => {
        sleeps.push(ms)
      },
    })

    const res = await client.createMemo({ content: '重试' })

    expect(res.name).toBe('memos/1')
    expect(requests).toHaveLength(2)
    expect(sleeps).toEqual([0])
  })

  test('鉴权失败不重试并给出明确错误', async () => {
    const { baseUrl, requests } = startFakeMemos({ authFail: true })
    const client = new MemosClient({ baseUrl, token: 'wrong-token', maxAttempts: 3 })

    await expect(client.createMemo({ content: 'x' })).rejects.toMatchObject({
      status: 401,
      retryable: false,
    })
    expect(requests).toHaveLength(1)
    await expect(client.createMemo({ content: 'x' })).rejects.toBeInstanceOf(MemosApiError)
  })

  test('缺少 token 直接报错', async () => {
    const { baseUrl } = startFakeMemos()
    const client = new MemosClient({ baseUrl, token: '' })
    await expect(client.createMemo({ content: 'x' })).rejects.toThrow('缺少 Memos Access Token')
  })
})
