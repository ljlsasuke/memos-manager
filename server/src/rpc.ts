import type { FlomoJob } from '@memos-manager/shared'

import { contract } from '@memos-manager/shared/contract'
import { implement, ORPCError } from '@orpc/server'

import type { FlomoStartInput } from './import/flomo/service'
import type { AppService } from './service'

import { AppError } from './errors'

type RpcDeps = Pick<
  AppService,
  | 'systemInfo'
  | 'verifyExe'
  | 'resolvePath'
  | 'setMemosExe'
  | 'listDir'
  | 'findFreePort'
  | 'listInstances'
  | 'createInstance'
  | 'updateInstance'
  | 'removeInstance'
  | 'startInstance'
  | 'stopInstance'
  | 'logs'
  | 'checkDataDir'
> & {
  flomo: {
    tokenStatus(instanceId: string): Promise<{ hasToken: boolean }>
    startImport(input: FlomoStartInput): Promise<{ jobId: string }>
    job(id: string): FlomoJob
    currentJob(): FlomoJob | null
    cancelJob(id: string): { ok: true }
  }
}

function mapError(err: unknown): never {
  if (err instanceof AppError) {
    const code = err.status === 404 ? 'NOT_FOUND' : err.status === 409 ? 'CONFLICT' : 'BAD_REQUEST'
    throw new ORPCError(code, { message: err.message })
  }
  throw err
}

function guarded<A, R>(fn: (input: A) => R | Promise<R>) {
  return async ({ input }: { input: A }): Promise<R> => {
    try {
      return await fn(input)
    } catch (err) {
      mapError(err)
    }
  }
}

function guardedNoInput<R>(fn: () => R | Promise<R>) {
  return async (): Promise<R> => {
    try {
      return await fn()
    } catch (err) {
      mapError(err)
    }
  }
}

/** oRPC 路由实现：只负责参数语义与错误映射，具体能力由 deps 注入，方便测试 */
export function createRpcRouter(deps: RpcDeps) {
  const os = implement(contract)

  return os.router({
    system: {
      get: os.system.get.handler(guardedNoInput(() => deps.systemInfo())),

      updateConfig: os.system.updateConfig.handler(async ({ input }) => {
        const raw = input.memosExe.trim()
        if (!raw) {
          await deps.setMemosExe('', undefined, input.rateLimitDisabled)
          return deps.systemInfo()
        }
        const exe = deps.resolvePath(raw)
        const check = await deps.verifyExe(exe)
        if (!check.ok) {
          throw new ORPCError('BAD_REQUEST', { message: `这个路径不可用：${check.error}` })
        }
        await deps.setMemosExe(exe, check.version, input.rateLimitDisabled)
        return deps.systemInfo()
      }),

      verifyExe: os.system.verifyExe.handler(({ input }) => {
        const raw = input.memosExe.trim()
        if (!raw) throw new ORPCError('BAD_REQUEST', { message: '请先填写路径' })
        return deps.verifyExe(deps.resolvePath(raw))
      }),
    },

    fs: {
      listDir: os.fs.listDir.handler(guarded((input) => deps.listDir(input.dir))),
    },

    port: {
      free: os.port.free.handler(guarded((input) => deps.findFreePort(input.from))),
    },

    flomo: {
      tokenStatus: os.flomo.tokenStatus.handler(guarded((input) => deps.flomo.tokenStatus(input.instanceId))),
      startImport: os.flomo.startImport.handler(guarded((input) => deps.flomo.startImport(input))),
      job: os.flomo.job.handler(guarded((input) => deps.flomo.job(input.id))),
      currentJob: os.flomo.currentJob.handler(guardedNoInput(() => deps.flomo.currentJob())),
      cancelJob: os.flomo.cancelJob.handler(guarded((input) => deps.flomo.cancelJob(input.id))),
    },

    instances: {
      list: os.instances.list.handler(guardedNoInput(() => deps.listInstances())),
      create: os.instances.create.handler(guarded((input) => deps.createInstance(input))),
      update: os.instances.update.handler(guarded((input) => deps.updateInstance(input.id, input.patch))),
      remove: os.instances.remove.handler(
        guarded((input) => deps.removeInstance(input.id, input.deleteData)),
      ),
      start: os.instances.start.handler(guarded((input) => deps.startInstance(input.id))),
      stop: os.instances.stop.handler(guarded((input) => deps.stopInstance(input.id))),
      logs: os.instances.logs.handler(guarded((input) => deps.logs(input.id, input.lines))),
      checkDataDir: os.instances.checkDataDir.handler(
        guarded((input) => deps.checkDataDir(input.dataDir, input.instanceId)),
      ),
    },
  })
}
