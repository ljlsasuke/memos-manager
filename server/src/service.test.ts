import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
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
) {
  return createService(null, { stateFile, logDir, verifyExe })
}

describe('service', () => {
  test('首次启动生成默认实例并持久化到状态文件', async () => {
    const service = await makeService()
    const state = service.state()

    expect(state.instances).toHaveLength(1)
    expect(state.instances[0]?.noArgs).toBe(true)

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
      noArgs: false,
      port,
      dataDir,
      autoStart: false,
    })
    expect(created.name).toBe('测试实例')
    expect(created.effectivePort).toBe(port)
    expect(service.state().instances).toHaveLength(2)

    const updated = await service.updateInstance(created.id, { name: '改名了' })
    expect(updated.name).toBe('改名了')
    expect((await service.listInstances()).some((i) => i.name === '改名了')).toBe(true)

    const disk = JSON.parse(await readFile(stateFile, 'utf8')) as ManagerState
    expect(disk.instances.some((i) => i.name === '改名了')).toBe(true)

    expect(await service.removeInstance(created.id)).toEqual({ ok: true })
    expect(service.state().instances).toHaveLength(1)
  })

  test('并发创建实例不会丢失状态更新', async () => {
    const service = await makeService()
    const port1 = (await service.findFreePort(21_000)).port
    const port2 = (await service.findFreePort(port1 + 1)).port

    const [a, b] = await Promise.all([
      service.createInstance({ name: 'a', noArgs: false, port: port1, dataDir: join(dir, 'ca') }),
      service.createInstance({ name: 'b', noArgs: false, port: port2, dataDir: join(dir, 'cb') }),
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
      service.createInstance({ name: 'x', noArgs: false, port: 80, dataDir: join(dir, 'd1') }),
    ).rejects.toMatchObject({ status: 400, message: '端口必须是 1024–65535 之间的整数' })

    await expect(
      service.createInstance({ name: 'x', noArgs: false, port, dataDir: join(dir, 'missing', 'd') }),
    ).rejects.toMatchObject({ status: 400 })

    await expect(
      service.createInstance({ name: 'x', noArgs: false, port, dataDir: '' }),
    ).rejects.toMatchObject({ status: 400, message: '请填写数据目录' })

    const first = await service.createInstance({
      name: 'a',
      noArgs: false,
      port,
      dataDir: join(dir, 'd1'),
    })
    await expect(
      service.createInstance({
        name: 'b',
        noArgs: false,
        port,
        dataDir: join(dir, 'd2'),
      }),
    ).rejects.toMatchObject({ status: 400 })

    const { port: port2 } = await service.findFreePort(20_200)
    await expect(
      service.createInstance({
        name: 'c',
        noArgs: false,
        port: port2,
        dataDir: join(dir, 'd1'),
      }),
    ).rejects.toMatchObject({ status: 400 })

    await service.removeInstance(first.id)
    await expect(service.removeInstance('missing')).rejects.toBeInstanceOf(AppError)
    await expect(service.removeInstance('missing')).rejects.toMatchObject({ status: 404 })
    await expect(service.startInstance('missing')).rejects.toMatchObject({ status: 404 })
  })

  test('删除实例时可一并删除数据目录', async () => {
    const service = await makeService()
    const dataDir = join(dir, 'data-delete')
    const { port } = await service.findFreePort(20_300)
    const created = await service.createInstance({
      name: '删目录',
      noArgs: false,
      port,
      dataDir,
    })
    await mkdir(dataDir, { recursive: true })
    await writeFile(join(dataDir, 'memos_prod.db'), 'db')

    await service.removeInstance(created.id, true)
    await expect(readFile(join(dataDir, 'memos_prod.db'))).rejects.toThrow()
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
      noArgs: false,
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
