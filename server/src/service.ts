import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

import type {
  DataDirCheck,
  DirListing,
  FreePortResult,
  InstanceFields,
  InstanceView,
  LogsResult,
  ManagerState,
  OkResult,
  SystemInfo,
  VerifyResult,
} from './types'

import { HOME, MANAGER_HOST, MANAGER_PORT, MEMOS_DEFAULT_PORT, defaultDataDir } from './config'
import { isInside, listDir } from './dirs'
import { AppError } from './errors'
import { FlomoImportService } from './import/flomo/service'
import { checkInstanceDataDir, normalizeInstance } from './instances'
import * as manager from './manager'
import * as plat from './platform'
import * as store from './store'

export interface AppService {
  state(): ManagerState
  systemInfo(): Promise<SystemInfo>
  verifyExe(candidate: string): Promise<VerifyResult>
  resolvePath(raw: string): string
  setMemosExe(exe: string, verifiedVersion?: string | null, rateLimitDisabled?: boolean): Promise<void>
  listDir(dir: string): DirListing
  findFreePort(from?: number): Promise<FreePortResult>
  listInstances(): Promise<InstanceView[]>
  createInstance(input: InstanceFields): Promise<InstanceView>
  updateInstance(id: string, input: InstanceFields): Promise<InstanceView>
  removeInstance(id: string, deleteData?: boolean): Promise<OkResult>
  startInstance(id: string): Promise<InstanceView>
  stopInstance(id: string): Promise<InstanceView>
  logs(id: string, lines?: number): Promise<LogsResult>
  /** 不落盘，只检查数据目录是否可用（表单选完目录后实时调用） */
  checkDataDir(dataDir: string, instanceId?: string | null): Promise<DataDirCheck>
  adoptOrphans(): Promise<void>
  autoStart(): Promise<void>
  flomo: FlomoImportService
}

export interface ServiceOptions {
  /** 测试用：覆盖状态文件路径，避免污染真实 ~/.memos-manager */
  stateFile?: string
  /** 测试用：覆盖 memos --version 校验实现，避免真实起进程 */
  verifyExe?: (candidate: string) => VerifyResult | Promise<VerifyResult>
  /** 测试用：覆盖日志目录 */
  logDir?: string
  /** 测试用：覆盖 flomo 附属数据（token/账本/快照）目录 */
  homeDir?: string
}

export async function createService(
  webDist: string | null,
  options: ServiceOptions = {},
): Promise<AppService> {
  const stateFile = options.stateFile
  const verifyExe = options.verifyExe ?? manager.verifyExe
  let state: ManagerState = await store.loadState(stateFile)
  manager.configure({ memosExe: state.memosExe, rateLimitDisabled: state.rateLimitDisabled })

  const persist = () => store.saveState(state, stateFile)

  /** 串行化所有会改 state 的操作，避免并发请求互相覆盖 */
  let stateQueue: Promise<void> = Promise.resolve()
  function serialize<T>(task: () => Promise<T>): Promise<T> {
    const run = stateQueue.then(task, task)
    stateQueue = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  /** --version 结果缓存，避免每次 /api/system 都起一个进程 */
  const versionCache = { path: '', version: null as string | null, at: 0 }

  async function findFreePort(from?: number): Promise<FreePortResult> {
    const base = from ?? MEMOS_DEFAULT_PORT
    // 已被实例登记的端口一律视为占用（即使实例未在运行）——
    // 「找空闲端口」的语义就是给一个与所有已有实例都不冲突的全新端口
    const taken = new Set(state.instances.map((i) => i.port))
    try {
      const port = await plat.findFreePort(
        Number.isInteger(base) ? base : MEMOS_DEFAULT_PORT,
        '127.0.0.1',
        taken,
      )
      return { port }
    } catch (err) {
      throw new AppError((err as Error).message)
    }
  }

  async function memoVersion(exe: string): Promise<string | null> {
    if (!exe || !existsSync(exe)) return null
    if (versionCache.path === exe && Date.now() - versionCache.at < 30_000) return versionCache.version
    const result = await verifyExe(exe)
    versionCache.path = exe
    versionCache.version = result.ok ? result.version : null
    versionCache.at = Date.now()
    return versionCache.version
  }

  async function systemInfo(): Promise<SystemInfo> {
    const exe = state.memosExe
    const exists = Boolean(exe) && existsSync(exe)
    return {
      platform: process.platform,
      managerPort: MANAGER_PORT,
      managerHost: MANAGER_HOST,
      home: HOME,
      memosExe: exe,
      memosExists: exists,
      memosVersion: exists ? await memoVersion(exe) : null,
      defaultDataDir: defaultDataDir(),
      defaultPort: MEMOS_DEFAULT_PORT,
      webDist,
      rateLimitDisabled: state.rateLimitDisabled,
    }
  }

  function setMemosExe(
    exe: string,
    verifiedVersion?: string | null,
    rateLimitDisabled?: boolean,
  ): Promise<void> {
    return serialize(async () => {
      state = {
        ...state,
        memosExe: exe,
        ...(rateLimitDisabled === undefined ? {} : { rateLimitDisabled }),
      }
      manager.configure({ memosExe: exe, rateLimitDisabled: state.rateLimitDisabled })
      await persist()
      if (exe && verifiedVersion !== undefined) {
        versionCache.path = exe
        versionCache.version = verifiedVersion
        versionCache.at = Date.now()
      }
    })
  }

  function findInstance(id: string) {
    const target = state.instances.find((i) => i.id === id)
    if (!target) throw new AppError('实例不存在', 404)
    return target
  }

  function createInstance(input: InstanceFields): Promise<InstanceView> {
    return serialize(async () => {
      const result = await normalizeInstance(input, null, state.instances)
      if (!result.ok) throw new AppError(result.error)
      state = { ...state, instances: [...state.instances, result.value] }
      await persist()
      return manager.view(result.value)
    })
  }

  function updateInstance(id: string, input: InstanceFields): Promise<InstanceView> {
    return serialize(async () => {
      const target = findInstance(id)
      const result = await normalizeInstance(input, target, state.instances)
      if (!result.ok) throw new AppError(result.error)
      state = {
        ...state,
        instances: state.instances.map((i) => (i.id === id ? result.value : i)),
      }
      await persist()
      return manager.view(result.value)
    })
  }

  function removeInstance(id: string, deleteData = false): Promise<OkResult> {
    return serialize(async () => {
      const target = findInstance(id)
      const view = await manager.view(target)
      if (view.healthy) throw new AppError('实例正在运行，请先停止再删除', 409)

      if (deleteData) {
        const dir = target.dataDir
        const guard = dir.length > 6 && !/^[a-zA-Z]:[\\/]?$/.test(dir) && !isInside(HOME, dir)
        if (!guard) throw new AppError(`拒绝清空可疑路径：${dir}`)
        // 只清空目录内容，保留目录本身（memos 期望目录存在，下次接管无需重建）
        const { readdir, rm } = await import('node:fs/promises')
        const children = await readdir(dir).catch(() => [] as string[])
        for (const child of children) {
          await rm(join(dir, child), { recursive: true, force: true }).catch(() => {})
        }
      }

      state = { ...state, instances: state.instances.filter((i) => i.id !== id) }
      await persist()
      // 附属数据清理：这里只声明「实例已删除」该做什么，
      // 具体删什么、怎么删（flomo token/账本/快照、实例日志）由各归属模块自行实现，
      // 存储形式（JSON/SQLite 等）的变化不影响本层。
      manager.forget(id)
      manager.forgetLog(id, options.logDir)
      await flomo.onInstanceRemoved(id)
      return { ok: true }
    })
  }

  async function startInstance(id: string): Promise<InstanceView> {
    const target = findInstance(id)
    try {
      return await manager.start(target)
    } catch (err) {
      throw new AppError((err as Error).message, 409)
    }
  }

  async function stopInstance(id: string): Promise<InstanceView> {
    const target = findInstance(id)
    try {
      return await manager.stop(target)
    } catch (err) {
      throw new AppError((err as Error).message, 409)
    }
  }

  async function adoptOrphans(): Promise<void> {
    await manager.adoptOrphans(state.instances)
  }

  async function autoStart(): Promise<void> {
    if (state.memosExe && existsSync(state.memosExe)) {
      await manager.autoStart(state.instances)
    } else if (state.instances.some((i) => i.autoStart)) {
      console.warn('  未配置 memos.exe，跳过 autoStart')
    }
  }

  const flomo = new FlomoImportService({
    homeDir: options.homeDir ?? HOME,
    findInstance: (id) => state.instances.find((item) => item.id === id),
    viewInstance: (inst) => manager.view(inst),
    startInstance: (id) => startInstance(id),
  })

  return {
    state: () => state,
    systemInfo,
    verifyExe: async (candidate) => verifyExe(candidate),
    resolvePath: (raw) => resolve(raw),
    setMemosExe,
    listDir: (dir) => {
      try {
        return listDir(dir)
      } catch (err) {
        if (err instanceof AppError) throw err
        throw new AppError((err as Error).message)
      }
    },
    findFreePort,
    listInstances: () => manager.listViews(state.instances),
    createInstance,
    updateInstance,
    removeInstance,
    startInstance,
    stopInstance,
    logs: async (id, lines = 300) => manager.tailLog(findInstance(id).id, lines, options.logDir),
    checkDataDir: (dataDir, instanceId) => checkInstanceDataDir(dataDir, instanceId, state.instances),
    adoptOrphans,
    autoStart,
    flomo,
  }
}
