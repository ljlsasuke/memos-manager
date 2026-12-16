import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { ManagerState } from './types'

import { loadState, saveState } from './store'

let dir: string
let file: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'memos-manager-test-'))
  file = join(dir, 'instances.json')
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('store', () => {
  test('saveState 写入合法 JSON 且不残留临时文件', async () => {
    const state: ManagerState = {
      version: 2,
      memosExe: 'C:/tools/memos.exe',
      rateLimitDisabled: false,
      instances: [
        {
          id: 'a',
          name: '测试实例',
          dataDir: 'C:/data/a',
          port: 8082,
          noArgs: false,
          autoStart: true,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    }

    await saveState(state, file)

    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual(state)
    expect(await readdir(dir)).toEqual(['instances.json'])
  })

  test('loadState 在文件不存在时生成默认实例并落盘', async () => {
    const state = await loadState(file)

    expect(state.version).toBe(2)
    expect(state.instances).toHaveLength(1)
    expect(state.instances[0]?.noArgs).toBe(true)
    expect(typeof state.memosExe).toBe('string')

    const onDisk = JSON.parse(await readFile(file, 'utf8')) as ManagerState
    expect(onDisk).toEqual(state)
  })

  test('loadState 读回已保存的状态', async () => {
    const state: ManagerState = {
      version: 2,
      memosExe: '/usr/bin/memos',
      rateLimitDisabled: false,
      instances: [],
    }
    await saveState(state, file)

    expect(await loadState(file)).toEqual(state)
  })

  test('状态文件损坏时备份并重新生成', async () => {
    await writeFile(file, '{ not json', 'utf8')

    const state = await loadState(file)

    expect(state.instances).toHaveLength(1)
    const entries = await readdir(dir)
    expect(entries.some((name) => name.startsWith('instances.json.broken-'))).toBe(true)
    expect(entries.includes('instances.json')).toBe(true)
  })

  test('旧记录缺字段时补齐默认值', async () => {
    await writeFile(file, JSON.stringify({ version: 2, instances: [{ id: 'x', name: '旧实例' }] }), 'utf8')

    const state = await loadState(file)
    const inst = state.instances[0]

    expect(inst?.id).toBe('x')
    expect(inst?.name).toBe('旧实例')
    expect(inst?.port).toBe(8081)
    expect(inst?.noArgs).toBe(false)
    expect(inst?.autoStart).toBe(false)
    expect(inst?.dataDir.length).toBeGreaterThan(0)
    expect(typeof inst?.createdAt).toBe('string')
    // 旧状态文件无此字段：默认保持 Memos 原生行为（限流开启）
    expect(state.rateLimitDisabled).toBe(false)
  })

  test('rateLimitDisabled 持久化并能读回', async () => {
    const state: ManagerState = {
      version: 2,
      memosExe: '/usr/bin/memos',
      rateLimitDisabled: true,
      instances: [],
    }
    await saveState(state, file)
    const loaded = await loadState(file)
    expect(loaded.rateLimitDisabled).toBe(true)
  })
})
