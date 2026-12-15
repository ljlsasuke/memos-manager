import type { Instance, InstanceView } from '@memos-manager/shared'

import { afterEach, describe, expect, test } from 'bun:test'
import { strToU8, zipSync } from 'fflate'
import { readFile } from 'node:fs/promises'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { AppError } from '../../errors'
import { FlomoImportService } from './service'

const HTML = `<!doctype html>
<html><body><div class="memos">
  <div class="memo">
    <div class="time">2026-12-01 09:30:00</div>
    <div class="content"><p>第一条 #测试</p></div>
    <div class="files"></div>
  </div>
  <div class="memo">
    <div class="time">2026-12-02 20:15:30</div>
    <div class="content"><p>第二条 #灵感</p></div>
    <div class="files"><img src="file/p.png"></div>
    <div class="audio-player">
      <audio><source src="file/v.m4a" type="audio/mp4"></audio>
      <div class="audio-player__content">转写第二行</div>
    </div>
  </div>
</div></body></html>`

function sampleZip(): Uint8Array {
  return zipSync({
    'index.html': strToU8(HTML),
    'file/p.png': new Uint8Array([1, 2, 3]),
    'file/v.m4a': new Uint8Array([4, 5, 6]),
  })
}

const instance: Instance = {
  id: 'inst1',
  name: '测试实例',
  dataDir: '/tmp/data',
  port: 18081,
  noArgs: false,
  autoStart: false,
  createdAt: '2026-01-01T00:00:00.000Z',
}

function makeView(port: number, healthy = true): InstanceView {
  return {
    ...instance,
    status: healthy ? 'running' : 'stopped',
    healthy,
    pid: healthy ? 1234 : null,
    owned: false,
    url: `http://127.0.0.1:${port}`,
    effectivePort: port,
    effectiveDataDir: instance.dataDir,
    exe: '',
    version: null,
    lastStartedAt: null,
    error: null,
    portFree: !healthy,
  }
}

let server: ReturnType<typeof Bun.serve> | undefined
let home: string | undefined

afterEach(async () => {
  server?.stop(true)
  server = undefined
  if (home) {
    await rm(home, { recursive: true, force: true })
    home = undefined
  }
})

function startFakeMemos() {
  const requests: Array<{ path: string; body: Record<string, unknown> }> = []
  let memoSeq = 0
  let attachmentSeq = 0
  server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(req) {
      const url = new URL(req.url)
      const body = (await req.json()) as Record<string, unknown>
      requests.push({ path: url.pathname, body })
      if (url.pathname === '/api/memos') {
        memoSeq++
        return Response.json({ name: `memos/${memoSeq}` })
      }
      if (url.pathname === '/api/attachments') {
        attachmentSeq++
        return Response.json({ name: `attachments/${attachmentSeq}` })
      }
      return Response.json({ message: 'not found' }, { status: 404 })
    },
  })
  return { requests, port: server.port! }
}

async function waitJob(service: FlomoImportService, jobId: string) {
  for (let i = 0; i < 200; i++) {
    const job = service.job(jobId)
    if (job.status !== 'running') return job
    await Bun.sleep(5)
  }
  throw new Error('等待导入任务超时')
}

describe('FlomoImportService', () => {
  test('预览返回统计和笔记摘要', async () => {
    home = await mkdtemp(join(tmpdir(), 'flomo-home-'))
    const service = new FlomoImportService({
      homeDir: home,
      findInstance: () => instance,
      viewInstance: async () => makeView(18081),
      startInstance: async () => makeView(18081),
    })

    const preview = service.createPreview(sampleZip(), 'my-export.zip')

    expect(preview.filename).toBe('my-export.zip')
    expect(preview.sessionId.length).toBeGreaterThan(0)
    expect(preview.summary).toMatchObject({
      total: 2,
      skipped: 0,
      imageCount: 1,
      audioCount: 1,
      withImages: 1,
      withAudio: 1,
      earliest: '2026-12-01 09:30:00',
      latest: '2026-12-02 20:15:30',
    })
    expect(preview.notes).toHaveLength(2)
    expect(preview.notes[1]).toMatchObject({
      timestamp: '2026-12-02 20:15:30',
      tags: ['灵感'],
      imageCount: 1,
      audioCount: 1,
      hasTranscript: true,
    })
  })

  test('导入创建 memo、上传附件、保存 token 与账本，重复导入会跳过', async () => {
    home = await mkdtemp(join(tmpdir(), 'flomo-home-'))
    const fake = startFakeMemos()
    const service = new FlomoImportService({
      homeDir: home,
      findInstance: (id) => (id === instance.id ? instance : undefined),
      viewInstance: async () => makeView(fake.port),
      startInstance: async () => makeView(fake.port),
    })

    const preview = service.createPreview(sampleZip(), 'flomo.zip')
    const { jobId } = await service.startImport({
      sessionId: preview.sessionId,
      instanceId: instance.id,
      token: 'Bearer secret',
      rememberToken: true,
      timezoneOffsetMinutes: 480,
    })
    const job = await waitJob(service, jobId)

    expect(job).toMatchObject({
      status: 'done',
      total: 2,
      processed: 2,
      created: 2,
      skipped: 0,
      failed: 0,
    })
    expect(job.errors).toEqual([])
    expect(fake.requests.filter((r) => r.path === '/api/memos')).toHaveLength(2)
    expect(fake.requests.filter((r) => r.path === '/api/attachments')).toHaveLength(2)

    expect(await service.tokenStatus(instance.id)).toEqual({ hasToken: true })
    const tokens = JSON.parse(await readFile(join(home, 'flomo-tokens.json'), 'utf8'))
    expect(tokens[instance.id]).toBe('secret')

    const ledger = JSON.parse(await readFile(join(home, 'flomo-imports.json'), 'utf8'))
    expect(Object.keys(ledger.instances[instance.id])).toHaveLength(2)

    // 重新上传同一份导出：全部按重复跳过，不再请求 Memos
    const preview2 = service.createPreview(sampleZip(), 'flomo.zip')
    const before = fake.requests.length
    const { jobId: jobId2 } = await service.startImport({
      sessionId: preview2.sessionId,
      instanceId: instance.id,
    })
    const job2 = await waitJob(service, jobId2)

    expect(job2).toMatchObject({
      status: 'done',
      total: 2,
      processed: 2,
      created: 0,
      skipped: 2,
      failed: 0,
    })
    expect(fake.requests.length).toBe(before)
  })

  test('实例未运行时自动启动后再导入', async () => {
    home = await mkdtemp(join(tmpdir(), 'flomo-home-'))
    const fake = startFakeMemos()
    let started = 0
    const service = new FlomoImportService({
      homeDir: home,
      findInstance: () => instance,
      viewInstance: async () => makeView(fake.port, false),
      startInstance: async () => {
        started++
        return makeView(fake.port, true)
      },
    })

    const preview = service.createPreview(sampleZip())
    const { jobId } = await service.startImport({
      sessionId: preview.sessionId,
      instanceId: instance.id,
      token: 'secret',
      skipDuplicates: false,
    })
    const job = await waitJob(service, jobId)

    expect(started).toBe(1)
    expect(job.status).toBe('done')
    expect(job.created).toBe(2)
  })

  test('缺少 token 返回 400，不保存；关联的实例不存在返回 404', async () => {
    home = await mkdtemp(join(tmpdir(), 'flomo-home-'))
    const service = new FlomoImportService({
      homeDir: home,
      findInstance: (id) => (id === instance.id ? instance : undefined),
      viewInstance: async () => makeView(18081),
      startInstance: async () => makeView(18081),
    })

    const preview = service.createPreview(sampleZip())
    await expect(
      service.startImport({ sessionId: preview.sessionId, instanceId: instance.id }),
    ).rejects.toMatchObject({ status: 400 })

    await expect(
      service.startImport({
        sessionId: preview.sessionId,
        instanceId: 'missing',
        token: 'secret',
      }),
    ).rejects.toMatchObject({ status: 404 })

    expect(await service.tokenStatus(instance.id)).toEqual({ hasToken: false })
    await expect(service.tokenStatus('missing')).rejects.toBeInstanceOf(AppError)
  })

  test('currentJob 返回最近任务，重启后从磁盘快照恢复', async () => {
    home = await mkdtemp(join(tmpdir(), 'flomo-home-'))
    const fake = startFakeMemos()
    const deps = {
      homeDir: home,
      findInstance: () => instance,
      viewInstance: async () => makeView(fake.port),
      startInstance: async () => makeView(fake.port),
    }
    const service = new FlomoImportService(deps)
    const preview = service.createPreview(sampleZip())
    const { jobId } = await service.startImport({
      sessionId: preview.sessionId,
      instanceId: instance.id,
      token: 'secret',
    })
    const job = await waitJob(service, jobId)
    expect(service.currentJob()).toMatchObject({ id: jobId, instanceId: instance.id, status: 'done' })

    const restored = new FlomoImportService(deps)
    expect(restored.currentJob()).toMatchObject({
      id: jobId,
      instanceId: instance.id,
      status: 'done',
      created: 2,
    })
    expect(restored.job(jobId).id).toBe(jobId)
    expect(job.status).toBe('done')
  })

  test('会话过期、任务不存在、取消已结束任务', async () => {
    home = await mkdtemp(join(tmpdir(), 'flomo-home-'))
    let now = 1_000_000
    const fake = startFakeMemos()
    const service = new FlomoImportService({
      homeDir: home,
      findInstance: () => instance,
      viewInstance: async () => makeView(fake.port),
      startInstance: async () => makeView(fake.port),
      now: () => now,
    })

    const preview = service.createPreview(sampleZip())
    const { jobId } = await service.startImport({
      sessionId: preview.sessionId,
      instanceId: instance.id,
      token: 'secret',
    })
    const job = await waitJob(service, jobId)
    expect(job.status).toBe('done')

    expect(() => service.cancelJob(jobId)).toThrow('任务已结束')

    now += 31 * 60_000
    await expect(
      service.startImport({
        sessionId: preview.sessionId,
        instanceId: instance.id,
        token: 'secret',
      }),
    ).rejects.toMatchObject({ status: 400 })
    expect(() => service.job(jobId)).toThrow('导入任务不存在或已过期')
  })
})
