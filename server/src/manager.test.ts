import { describe, expect, test } from 'bun:test'

import type { Instance } from './types'

import { MEMOS_DEFAULT_PORT, defaultDataDir } from './config'
import { effective } from './manager'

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
