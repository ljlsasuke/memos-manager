import { describe, expect, test } from 'bun:test'
import { createServer } from 'node:http'

import type { Instance } from './types'

import { MEMOS_DEFAULT_PORT, defaultDataDir } from './config'
import { configure, effective, stop, verifyExe } from './manager'

const base: Instance = {
  id: 'i1',
  name: '实例',
  dataDir: '/data/custom',
  port: 9000,
  noArgs: false,
  autoStart: false,
  createdAt: '2026-01-01T00:00:00.000Z',
}

describe('effective', () => {
  test('显式参数实例使用记录里的端口与数据目录', () => {
    expect(effective(base)).toEqual({ port: 9000, dataDir: '/data/custom' })
  })

  test('noArgs 实例忽略记录值，返回 memos 默认端口与目录', () => {
    expect(effective({ ...base, noArgs: true })).toEqual({
      port: MEMOS_DEFAULT_PORT,
      dataDir: defaultDataDir(),
    })
  })
})

describe('verifyExe', () => {
  test('异步执行 --version 并解析版本', async () => {
    const result = await verifyExe(process.execPath)
    expect(result.ok).toBe(true)
    expect(result.version).toBeTruthy()
  })

  test('不存在的路径返回失败', async () => {
    const result = await verifyExe('/definitely/not/exist/memos')
    expect(result.ok).toBe(false)
    expect(result.error).toContain('文件不存在')
  })
})

describe('stop', () => {
  test('端口被非本管理器的进程占用时拒绝结束', async () => {
    const server = createServer((req, res) => {
      if (req.url === '/healthz') {
        res.statusCode = 200
        res.end('ok')
      } else {
        res.statusCode = 404
        res.end()
      }
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0

    configure({ memosExe: '' })
    try {
      await expect(stop({ ...base, port, dataDir: '/tmp/not-ours' })).rejects.toThrow('已拒绝结束')
      expect(server.listening).toBe(true)
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
})
