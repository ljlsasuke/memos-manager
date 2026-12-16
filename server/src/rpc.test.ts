import { createRouterClient } from '@orpc/server'
import { describe, expect, test } from 'bun:test'

import type { InstanceView, SystemInfo, VerifyResult } from './types'

import { AppError } from './errors'
import { createRpcRouter } from './rpc'

const systemInfo: SystemInfo = {
  platform: 'test',
  managerPort: 8099,
  managerHost: '127.0.0.1',
  home: '/tmp/home',
  memosExe: '',
  memosExists: false,
  memosVersion: null,
  defaultDataDir: '/tmp/memos',
  defaultPort: 8081,
  webDist: null,
  rateLimitDisabled: false,
}

const verifyOk: VerifyResult = { ok: true, version: '1.2.3', error: null }

const view: InstanceView = {
  id: 'i1',
  name: '实例',
  dataDir: '/tmp/data',
  port: 8082,
  autoStart: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  status: 'stopped',
  healthy: false,
  pid: null,
  owned: false,
  url: 'http://127.0.0.1:8082',
  exe: '',
  version: null,
  lastStartedAt: null,
  error: null,
  portFree: true,
}

function makeDeps() {
  const calls: string[] = []
  const deps = {
    systemInfo: async () => {
      calls.push('systemInfo')
      return systemInfo
    },
    verifyExe: async (candidate: string): Promise<VerifyResult> => {
      calls.push(`verify:${candidate}`)
      return candidate.includes('bad') ? { ok: false, version: null, error: '不是 memos' } : verifyOk
    },
    resolvePath: (raw: string) => {
      calls.push(`resolve:${raw}`)
      return `/resolved/${raw}`
    },
    setMemosExe: async (exe: string, version?: string | null) => {
      calls.push(`set:${exe}:${version ?? ''}`)
    },
    listDir: (dir: string) => {
      calls.push(`dir:${dir}`)
      return { dir, parent: null, dirs: ['a'], files: ['memos.exe'] }
    },
    findFreePort: async (from?: number) => {
      calls.push(`port:${from ?? ''}`)
      return { port: from ?? 8081 }
    },
    listInstances: async () => {
      calls.push('list')
      return [view]
    },
    createInstance: async (input: unknown) => {
      calls.push(`create:${JSON.stringify(input)}`)
      return view
    },
    updateInstance: async (id: string, input: unknown) => {
      calls.push(`update:${id}:${JSON.stringify(input)}`)
      return { ...view, name: '改名' }
    },
    removeInstance: async (id: string, deleteData?: boolean) => {
      calls.push(`remove:${id}:${deleteData ?? false}`)
      if (id === 'missing') throw new AppError('实例不存在', 404)
      if (id === 'running') throw new AppError('实例正在运行', 409)
      return { ok: true as const }
    },
    startInstance: async (id: string) => {
      calls.push(`start:${id}`)
      if (id === 'conflict') throw new AppError('端口被占用', 409)
      return view
    },
    stopInstance: async (id: string) => {
      calls.push(`stop:${id}`)
      return view
    },
    logs: async (id: string, lines?: number) => {
      calls.push(`logs:${id}:${lines ?? ''}`)
      return { path: `/logs/${id}.log`, content: 'ok', exists: true }
    },
    checkDataDir: async (dataDir: string, instanceId?: string | null) => {
      calls.push(`checkDataDir:${dataDir}:${instanceId ?? ''}`)
      return { ok: true, message: '' }
    },
    flomo: {
      tokenStatus: async (instanceId: string) => {
        calls.push(`tokenStatus:${instanceId}`)
        return { hasToken: instanceId === 'i1' }
      },
      startImport: async (input: { sessionId: string; instanceId: string }) => {
        calls.push(`startImport:${input.sessionId}:${input.instanceId}`)
        return { jobId: 'job1' }
      },
      job: (id: string) => {
        calls.push(`job:${id}`)
        if (id === 'missing') throw new AppError('导入任务不存在或已过期', 404)
        return {
          id,
          instanceId: 'i1',
          status: 'done' as const,
          total: 1,
          processed: 1,
          created: 1,
          skipped: 0,
          failed: 0,
          errors: [],
          startedAt: '2026-01-01T00:00:00.000Z',
          finishedAt: '2026-01-01T00:00:01.000Z',
          elapsedMs: 1000,
          requestCount: 2,
          retryCount: 0,
          avgRequestMs: 500,
          ratePerMinute: 60,
          etaMs: 0,
          logFile: null,
        }
      },
      currentJob: () => {
        calls.push('currentJob')
        return {
          id: 'job1',
          instanceId: 'i1',
          status: 'done' as const,
          total: 1,
          processed: 1,
          created: 1,
          skipped: 0,
          failed: 0,
          errors: [],
          startedAt: '2026-01-01T00:00:00.000Z',
          finishedAt: '2026-01-01T00:00:01.000Z',
          elapsedMs: 1000,
          requestCount: 2,
          retryCount: 0,
          avgRequestMs: 500,
          ratePerMinute: 60,
          etaMs: 0,
          logFile: null,
        }
      },
      cancelJob: (id: string) => {
        calls.push(`cancelJob:${id}`)
        return { ok: true as const }
      },
    },
  }
  return { deps, calls }
}

function makeClient() {
  const { deps, calls } = makeDeps()
  return { client: createRouterClient(createRpcRouter(deps)), calls }
}

describe('rpc router', () => {
  test('system.get 返回 systemInfo', async () => {
    const { client } = makeClient()
    expect(await client.system.get()).toEqual(systemInfo)
  })

  test('system.updateConfig 校验通过后保存解析后的绝对路径和版本', async () => {
    const { client, calls } = makeClient()
    const result = await client.system.updateConfig({ memosExe: '  memos  ' })

    expect(result).toEqual(systemInfo)
    expect(calls).toContain('resolve:memos')
    expect(calls).toContain('verify:/resolved/memos')
    expect(calls).toContain('set:/resolved/memos:1.2.3')
  })

  test('system.updateConfig 路径为空时清空配置', async () => {
    const { client, calls } = makeClient()
    await client.system.updateConfig({ memosExe: '   ' })

    expect(calls).toContain('set::')
    expect(calls.some((c) => c.startsWith('verify:'))).toBe(false)
  })

  test('system.updateConfig 校验失败返回 BAD_REQUEST 且不保存', async () => {
    const { client, calls } = makeClient()
    await expect(client.system.updateConfig({ memosExe: 'bad' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: '这个路径不可用：不是 memos',
    })
    expect(calls.some((c) => c.startsWith('set:'))).toBe(false)
  })

  test('system.verifyExe 空路径返回 BAD_REQUEST', async () => {
    const { client } = makeClient()
    await expect(client.system.verifyExe({ memosExe: '' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: '请先填写路径',
    })
  })

  test('fs.listDir 与 port.free 透传参数', async () => {
    const { client, calls } = makeClient()
    const listing = await client.fs.listDir({ dir: '/tmp' })
    expect(listing.dirs).toEqual(['a'])
    expect(await client.port.free({ from: 9000 })).toEqual({ port: 9000 })
    expect(calls).toContain('dir:/tmp')
    expect(calls).toContain('port:9000')
  })

  test('instances 各方法透传参数与默认值', async () => {
    const { client, calls } = makeClient()
    expect(await client.instances.list()).toHaveLength(1)
    await client.instances.create({
      name: '新实例',
      port: 8082,
      dataDir: '/tmp/data',
      autoStart: false,
    })
    expect(await client.instances.update({ id: 'i1', patch: { name: '改名' } })).toMatchObject({
      name: '改名',
    })
    expect(await client.instances.start({ id: 'i1' })).toEqual(view)
    expect(await client.instances.stop({ id: 'i1' })).toEqual(view)
    const logs = await client.instances.logs({ id: 'i1', lines: 20 })
    expect(logs.exists).toBe(true)
    expect(await client.instances.checkDataDir({ dataDir: '/tmp/data', instanceId: 'i1' })).toEqual({
      ok: true,
      message: '',
    })
    expect(await client.instances.remove({ id: 'i1' })).toEqual({ ok: true })

    expect(calls).toContain('list')
    expect(calls.some((c) => c.startsWith('create:'))).toBe(true)
    expect(calls).toContain('update:i1:{"name":"改名"}')
    expect(calls).toContain('start:i1')
    expect(calls).toContain('stop:i1')
    expect(calls).toContain('logs:i1:20')
    expect(calls).toContain('checkDataDir:/tmp/data:i1')
    expect(calls).toContain('remove:i1:false')
  })

  test('flomo 接口透传参数并映射错误', async () => {
    const { client, calls } = makeClient()
    expect(await client.flomo.tokenStatus({ instanceId: 'i1' })).toEqual({ hasToken: true })
    expect(
      await client.flomo.startImport({ sessionId: 's1', instanceId: 'i1', rememberToken: true }),
    ).toEqual({ jobId: 'job1' })
    const job = await client.flomo.job({ id: 'job1' })
    expect(job.status).toBe('done')
    expect((await client.flomo.currentJob())?.id).toBe('job1')
    expect(await client.flomo.cancelJob({ id: 'job1' })).toEqual({ ok: true })
    expect(calls).toContain('currentJob')
    expect(calls).toContain('tokenStatus:i1')
    expect(calls).toContain('startImport:s1:i1')
    expect(calls).toContain('job:job1')
    expect(calls).toContain('cancelJob:job1')

    await expect(client.flomo.job({ id: 'missing' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: '导入任务不存在或已过期',
    })
  })

  test('AppError 状态码映射为对应 ORPCError code', async () => {
    const { client } = makeClient()
    await expect(client.instances.remove({ id: 'missing' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: '实例不存在',
    })
    await expect(client.instances.remove({ id: 'running' })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: '实例正在运行',
    })
    await expect(client.instances.start({ id: 'conflict' })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: '端口被占用',
    })
  })
})
