import type { DataDirCheck, FormValues, InstanceView } from '@/types'

import { orpc } from '@/api/orpc'

/** 实例的增删改查与启停 */
export interface InstancesApi {
  list(): Promise<InstanceView[]>
  create(body: FormValues): Promise<InstanceView>
  update(id: string, body: Partial<FormValues>): Promise<InstanceView>
  /** deleteData: 同时清空数据目录内容（目录本身保留） */
  remove(id: string, options?: { deleteData?: boolean }): Promise<{ ok: true }>
  start(id: string): Promise<InstanceView>
  stop(id: string): Promise<InstanceView>
  /** 实例运行日志尾部 */
  logs(id: string, lines?: number): Promise<{ path: string; content: string; exists: boolean }>
  /** 从 from 开始找一个空闲端口（自动跳过所有已登记端口） */
  freePort(from: number): Promise<{ port: number }>
  /** 检查数据目录是否可用（不落盘；编辑已有实例时传 instanceId 以校验运行/已写入数据规则） */
  checkDataDir(dataDir: string, instanceId?: string | null): Promise<DataDirCheck>
}

/** 实现类不导出：外部只能拿到 singleton */
class InstancesApiClient implements InstancesApi {
  list(): Promise<InstanceView[]> {
    return orpc.instances.list()
  }

  create(body: FormValues): Promise<InstanceView> {
    return orpc.instances.create(body)
  }

  update(id: string, body: Partial<FormValues>): Promise<InstanceView> {
    return orpc.instances.update({ id, patch: body })
  }

  remove(id: string, options?: { deleteData?: boolean }): Promise<{ ok: true }> {
    return orpc.instances.remove({ id, deleteData: options?.deleteData })
  }

  start(id: string): Promise<InstanceView> {
    return orpc.instances.start({ id })
  }

  stop(id: string): Promise<InstanceView> {
    return orpc.instances.stop({ id })
  }

  logs(id: string, lines = 300): Promise<{ path: string; content: string; exists: boolean }> {
    return orpc.instances.logs({ id, lines })
  }

  freePort(from: number): Promise<{ port: number }> {
    return orpc.port.free({ from })
  }

  checkDataDir(dataDir: string, instanceId?: string | null): Promise<DataDirCheck> {
    return orpc.instances.checkDataDir({ dataDir, instanceId: instanceId ?? null })
  }
}

export const instancesApi: InstancesApi = new InstancesApiClient()
