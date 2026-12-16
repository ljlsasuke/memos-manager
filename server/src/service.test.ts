import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { strToU8, zipSync } from 'fflate'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { ManagerState } from './types'

import { AppError } from './errors'
import { createService } from './service'

let dir: string
let stateFile: string
let logDir: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'memos-manager-service-'))
  stateFile = join(dir, 'instances.json')
  logDir = join(dir, 'logs')
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

async function makeService(
  verifyExe?: (candidate: string) => { ok: boolean; version: string | null; error: string | null },
  options?: { homeDir?: string },
) {
  return createService(null, { stateFile, logDir, verifyExe, ...options })
}

describe('service', () => {
  test('首次启动生成默认实例并持久化到状态文件', async () => {
    const service = await makeService()
    const state = service.state()

    expect(state.instances).toHaveLength(1)
    expect(state.instances[0]?.port).toBe(8081)
    expect(state.instances[0]?.dataDir.length).toBeGreaterThan(0)

    const onDisk = JSON.parse(await readFile(stateFile, 'utf8')) as ManagerState
    expect(onDisk.instances).toHaveLength(1)

    const info = await service.systemInfo()
    expect(info.managerPort).toBe(8099)
    expect(info.defaultPort).toBe(8081)
    expect(info.home.length).toBeGreaterThan(0)
  })

  test('实例创建、更新、删除及持久化', async () => {
    const service = await makeService()
    const dataDir = join(dir, 'data')
    const { port } = await service.findFreePort(20_000)

    const created = await service.createInstance({
      name: '测试实例',
      port,
      dataDir,
      autoStart: false,
    })
    expect(created.name).toBe('测试实例')
    expect(created.port).toBe(port)
    expect(service.state().instances).toHaveLength(2)

    const updated = await service.updateInstance(created.id, { name: '改名了' })
    expect(updated.name).toBe('改名了')
    expect((await service.listInstances()).some((i) => i.name === '改名了')).toBe(true)

    const disk = JSON.parse(await readFile(stateFile, 'utf8')) as ManagerState
    expect(disk.instances.some((i) => i.name === '改名了')).toBe(true)

    expect(await service.removeInstance(created.id)).toEqual({ ok: true })
    expect(service.state().instances).toHaveLength(1)
  })

  test('数据目录写入数据后不允许修改，空目录可以修改', async () => {
    const service = await makeService()
    const oldDir = join(dir, 'data-immutable')
    const { port } = await service.findFreePort(23_000)
    const created = await service.createInstance({ name: '锁目录', port, dataDir: oldDir })
    // 新建时目录不存在也会自动创建
    expect(existsSync(oldDir)).toBe(true)

    // 目录还没有数据：允许换目录，新目录不存在也会自动创建
    const newDir = join(dir, 'data-moved')
    const moved = await service.updateInstance(created.id, { dataDir: newDir })
    expect(moved.dataDir).toBe(newDir)
    expect(existsSync(newDir)).toBe(true)

    // 目录里写入数据后：拒绝修改并保留原目录
    await writeFile(join(newDir, 'memos_prod.db'), 'sqlite')
    await expect(
      service.updateInstance(created.id, { dataDir: join(dir, 'data-other') }),
    ).rejects.toMatchObject({ status: 400 })
    const after = service.state().instances.find((i) => i.id === created.id)
    expect(after?.dataDir).toBe(newDir)
    expect(existsSync(join(dir, 'data-other'))).toBe(false)
  })

  test('非空目录缺少 memos_prod.db 时拒绝作为数据目录，已有 memos 数据目录允许接管', async () => {
    const service = await makeService()
    const { port } = await service.findFreePort(23_100)

    const foreign = join(dir, 'flomo-export')
    await mkdir(foreign, { recursive: true })
    await writeFile(join(foreign, 'notes.zip'), 'zip')
    await expect(service.createInstance({ name: '混用', port, dataDir: foreign })).rejects.toMatchObject({
      status: 400,
    })

    const existing = join(dir, 'existing-memos')
    await mkdir(existing, { recursive: true })
    await writeFile(join(existing, 'memos_prod.db'), 'sqlite')
    const created = await service.createInstance({
      name: '接管',
      port,
      dataDir: existing,
    })
    expect(created.dataDir).toBe(existing)
  })

  test('checkDataDir 只检查不写入，返回可用提示或拒绝理由', async () => {
    const service = await makeService()

    // 不存在的目录：提示保存时会创建，且不会真的创建
    const freshDir = join(dir, 'check-fresh')
    expect(await service.checkDataDir(freshDir)).toEqual({
      ok: true,
      message: '目录不存在，保存时会自动创建',
    })
    expect(existsSync(freshDir)).toBe(false)

    // 空目录
    const emptyDir = join(dir, 'check-empty')
    await mkdir(emptyDir, { recursive: true })
    expect((await service.checkDataDir(emptyDir)).ok).toBe(true)

    // 非空且无 memos_prod.db
    const foreign = join(dir, 'check-foreign')
    await mkdir(foreign, { recursive: true })
    await writeFile(join(foreign, 'notes.zip'), 'zip')
    expect(await service.checkDataDir(foreign)).toMatchObject({ ok: false })

    // 已有 memos 数据目录
    const memosDir = join(dir, 'check-memos')
    await mkdir(memosDir, { recursive: true })
    await writeFile(join(memosDir, 'memos_prod.db'), 'sqlite')
    expect((await service.checkDataDir(memosDir)).ok).toBe(true)

    // 与其它实例目录冲突
    const { port } = await service.findFreePort(23_200)
    const created = await service.createInstance({ name: '已有', port, dataDir: memosDir })
    expect(await service.checkDataDir(memosDir)).toMatchObject({ ok: false })
    // 编辑自身且未改目录：合法、无提示
    expect(await service.checkDataDir(memosDir, created.id)).toEqual({ ok: true, message: '' })
    // 已写入数据的实例改到其它目录：拒绝
    expect(await service.checkDataDir(emptyDir, created.id)).toMatchObject({ ok: false })
  })

  test('findFreePort 跳过已登记端口（即使实例未在运行）', async () => {
    const service = await makeService()
    const { port: first } = await service.findFreePort(22_000)
    await service.createInstance({
      name: '占端口',
      port: first,
      dataDir: join(dir, 'd-port'),
    })

    // 该实例未启动，但端口已登记：从它开始查找必须跳过它
    const next = await service.findFreePort(first)
    expect(next.port).toBeGreaterThan(first)
  })

  test('并发创建实例不会丢失状态更新', async () => {
    const service = await makeService()
    const port1 = (await service.findFreePort(21_000)).port
    const port2 = (await service.findFreePort(port1 + 1)).port

    const [a, b] = await Promise.all([
      service.createInstance({ name: 'a', port: port1, dataDir: join(dir, 'ca') }),
      service.createInstance({ name: 'b', port: port2, dataDir: join(dir, 'cb') }),
    ])

    expect(a.name).toBe('a')
    expect(b.name).toBe('b')
    expect(service.state().instances).toHaveLength(3)

    const disk = JSON.parse(await readFile(stateFile, 'utf8')) as ManagerState
    expect(disk.instances).toHaveLength(3)
  })

  test('实例校验失败抛出对应状态的 AppError', async () => {
    const service = await makeService()
    const { port } = await service.findFreePort(20_100)

    await expect(
      service.createInstance({ name: 'x', port: 80, dataDir: join(dir, 'd1') }),
    ).rejects.toMatchObject({ status: 400, message: '端口必须是 1024–65535 之间的整数' })

    await expect(
      service.createInstance({ name: 'x', port, dataDir: join(dir, 'missing', 'd') }),
    ).rejects.toMatchObject({ status: 400 })

    await expect(service.createInstance({ name: 'x', port, dataDir: '' })).rejects.toMatchObject({
      status: 400,
      message: '请填写数据目录',
    })

    const first = await service.createInstance({
      name: 'a',
      port,
      dataDir: join(dir, 'd1'),
    })
    await expect(
      service.createInstance({
        name: 'b',
        port,
        dataDir: join(dir, 'd2'),
      }),
    ).rejects.toMatchObject({ status: 400 })

    const { port: port2 } = await service.findFreePort(20_200)
    await expect(
      service.createInstance({
        name: 'c',
        port: port2,
        dataDir: join(dir, 'd1'),
      }),
    ).rejects.toMatchObject({ status: 400 })

    await service.removeInstance(first.id)
    await expect(service.removeInstance('missing')).rejects.toBeInstanceOf(AppError)
    await expect(service.removeInstance('missing')).rejects.toMatchObject({ status: 404 })
    await expect(service.startInstance('missing')).rejects.toMatchObject({ status: 404 })
  })

  test('删除实例时可一并清空数据目录内容（保留目录本身）', async () => {
    const service = await makeService()
    const dataDir = join(dir, 'data-delete')
    const { port } = await service.findFreePort(20_300)
    const created = await service.createInstance({
      name: '删目录',
      port,
      dataDir,
    })
    await mkdir(dataDir, { recursive: true })
    await writeFile(join(dataDir, 'memos_prod.db'), 'db')

    await service.removeInstance(created.id, true)
    await expect(readFile(join(dataDir, 'memos_prod.db'))).rejects.toThrow()
    // 目录本身保留，内部已被清空
    expect(existsSync(dataDir)).toBe(true)
    expect((await readdir(dataDir)).length).toBe(0)
  })

  test('删除实例时清理 flomo 附属数据与实例日志', async () => {
    const home = join(dir, 'flomo-home')
    await mkdir(home, { recursive: true })
    const service = await makeService(undefined, { homeDir: home })
    const { port } = await service.findFreePort(20_400)
    const created = await service.createInstance({
      name: '清理',
      port,
      dataDir: join(dir, 'd-clean'),
    })

    await writeFile(join(home, 'flomo-tokens.json'), JSON.stringify({ [created.id]: 'secret-token' }))
    await writeFile(
      join(home, 'flomo-imports.json'),
      JSON.stringify({ version: 1, instances: { [created.id]: { fp: 'memo1' } } }),
    )
    await writeFile(
      join(home, 'flomo-job.json'),
      JSON.stringify({
        id: 'job1',
        instanceId: created.id,
        status: 'done',
        total: 1,
        processed: 1,
        created: 1,
        skipped: 0,
        failed: 0,
        errors: [],
        startedAt: new Date().toISOString(),
        finishedAt: new Date().toISOString(),
      }),
    )
    const logFile = join(logDir, `${created.id}.log`)
    await mkdir(logDir, { recursive: true })
    await writeFile(logFile, 'log')

    await service.removeInstance(created.id)

    expect(await readFile(join(home, 'flomo-tokens.json'), 'utf8')).not.toContain(created.id)
    expect(await readFile(join(home, 'flomo-imports.json'), 'utf8')).not.toContain(created.id)
    expect(existsSync(join(home, 'flomo-job.json'))).toBe(false)
    expect(existsSync(logFile)).toBe(false)
  })

  test('导入链路集成：真实删除实例后，flomo 附属数据与快照被接线清理', async () => {
    // 与上一个测试的区别：不手写 JSON 预置文件，而是真实走一遍
    // 导入（预览 → startImport → 落账本/存 token/写快照），再删实例，
    // 验证 service.ts 编排层确实把清理调用接上了（防止 forgetInstance 等
    // 方法存在但从未被调用这类 wiring 回归）
    const home = join(dir, 'flomo-home-wiring')
    await mkdir(home, { recursive: true })
    const service = await makeService(undefined, { homeDir: home })

    // 用假 Memos 接住导入请求
    let memoSeq = 0
    const fakeServer = Bun.serve({
      port: 0,
      hostname: '127.0.0.1',
      fetch: () => {
        memoSeq++
        return Response.json({ name: `memos/${memoSeq}` })
      },
    })

    const created = await service.createInstance({
      name: '接线',
      port: fakeServer.port,
      dataDir: join(dir, 'd-wiring'),
    })

    const flomo = service.flomo
    const zip = zipSync({
      'index.html': strToU8(
        `<!doctype html><html><body><div class="memos">` +
          `<div class="memo"><div class="time">2026-12-01 09:30:00</div>` +
          `<div class="content"><p>集成测试 #测试</p></div></div>` +
          `</body></html>`,
      ),
    })
    const preview = flomo.createPreview(zip)
    expect(preview.summary.total).toBe(1)

    const { jobId } = await flomo.startImport({
      sessionId: preview.sessionId,
      instanceId: created.id,
      token: 'secret',
      rememberToken: true,
    })
    for (let i = 0; i < 200; i++) {
      if (flomo.job(jobId).status !== 'running') break
      await Bun.sleep(5)
    }
    expect(flomo.job(jobId)).toMatchObject({ status: 'done', created: 1 })

    // 停掉假 Memos：实例端口空闲后才能通过删除前置校验（probeHealth）
    fakeServer.stop(true)
    await Bun.sleep(100)

    // 导入副作用都在磁盘上
    expect(existsSync(join(home, 'flomo-tokens.json'))).toBe(true)
    const ledgerBefore = JSON.parse(await readFile(join(home, 'flomo-imports.json'), 'utf8')) as {
      instances: Record<string, unknown>
    }
    expect(Object.keys(ledgerBefore.instances)).toContain(created.id)
    expect(existsSync(join(home, 'flomo-job.json'))).toBe(true)

    // 删除实例 → 所有附属数据应被清掉
    await service.removeInstance(created.id)

    const tokensAfter = JSON.parse(await readFile(join(home, 'flomo-tokens.json'), 'utf8')) as Record<
      string,
      string
    >
    expect(Object.keys(tokensAfter)).not.toContain(created.id)
    const ledgerAfter = JSON.parse(await readFile(join(home, 'flomo-imports.json'), 'utf8')) as {
      instances: Record<string, unknown>
    }
    expect(Object.keys(ledgerAfter.instances)).not.toContain(created.id)
    expect(existsSync(join(home, 'flomo-job.json'))).toBe(false)
    expect(existsSync(join(logDir, `${created.id}.log`))).toBe(false)

    fakeServer.stop(true)
  })

  test('setMemosExe 持久化路径并缓存版本', async () => {
    let verifyCalls = 0
    const fakeExe = join(dir, 'fake-memos.exe')
    await writeFile(fakeExe, '')

    const service = await makeService(() => {
      verifyCalls++
      return { ok: true, version: '1.2.3', error: null }
    })

    await service.setMemosExe(fakeExe, '1.2.3')
    const info = await service.systemInfo()

    expect(info.memosExe).toBe(fakeExe)
    expect(info.memosExists).toBe(true)
    expect(info.memosVersion).toBe('1.2.3')
    expect(verifyCalls).toBe(0)

    const disk = JSON.parse(await readFile(stateFile, 'utf8')) as ManagerState
    expect(disk.memosExe).toBe(fakeExe)
  })

  test('listDir 列出目录并过滤隐藏目录与非可执行文件', async () => {
    const service = await makeService()
    const target = join(dir, 'browse')
    await mkdir(join(target, 'sub'), { recursive: true })
    await mkdir(join(target, '.hidden'), { recursive: true })
    await writeFile(join(target, 'memos.exe'), '')
    await writeFile(join(target, 'readme.txt'), '')

    const listing = service.listDir(target)
    expect(listing.dir).toBe(target)
    expect(listing.dirs).toEqual(['sub'])
    expect(listing.files).toEqual(['memos.exe'])

    expect(() => service.listDir(join(dir, 'nope'))).toThrow(AppError)
  })

  test('logs 读取日志尾部并校验实例存在', async () => {
    const service = await makeService()
    const { port } = await service.findFreePort(20_400)
    const created = await service.createInstance({
      name: 'logged',
      port,
      dataDir: join(dir, 'data-logs'),
    })

    expect((await service.logs(created.id)).exists).toBe(false)

    await mkdir(logDir, { recursive: true })
    await writeFile(join(logDir, `${created.id}.log`), 'line1\nline2\nline3')

    const tail = await service.logs(created.id, 2)
    expect(tail.exists).toBe(true)
    expect(tail.content).toBe('line2\nline3')

    await expect(service.logs('missing')).rejects.toMatchObject({ status: 404 })
  })
})
