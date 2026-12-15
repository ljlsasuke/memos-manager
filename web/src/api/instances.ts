import type { FormValues, InstanceView } from '@/types'

import { request } from '@/api/client'

/** 实例的增删改查与启停 */
export interface InstancesApi {
  list(): Promise<InstanceView[]>
  create(body: FormValues): Promise<InstanceView>
  update(id: string, body: Partial<FormValues>): Promise<InstanceView>
  remove(id: string): Promise<{ ok: true }>
  start(id: string): Promise<InstanceView>
  stop(id: string): Promise<InstanceView>
  /** 实例运行日志尾部 */
  logs(id: string, lines?: number): Promise<{ path: string; content: string; exists: boolean }>
  /** 从 from 开始找一个空闲端口 */
  freePort(from: number): Promise<{ port: number }>
}

/** 实现类不导出：外部只能拿到 singleton */
class InstancesApiClient implements InstancesApi {
  list(): Promise<InstanceView[]> {
    return request<InstanceView[]>('/api/instances')
  }

  create(body: FormValues): Promise<InstanceView> {
    return request<InstanceView>('/api/instances', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  }

  update(id: string, body: Partial<FormValues>): Promise<InstanceView> {
    return request<InstanceView>(`/api/instances/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
  }

  remove(id: string): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/api/instances/${id}`, { method: 'DELETE' })
  }

  start(id: string): Promise<InstanceView> {
    return request<InstanceView>(`/api/instances/${id}/start`, { method: 'POST' })
  }

  stop(id: string): Promise<InstanceView> {
    return request<InstanceView>(`/api/instances/${id}/stop`, { method: 'POST' })
  }

  logs(id: string, lines = 300): Promise<{ path: string; content: string; exists: boolean }> {
    return request<{ path: string; content: string; exists: boolean }>(
      `/api/instances/${id}/logs?lines=${lines}`,
    )
  }

  freePort(from: number): Promise<{ port: number }> {
    return request<{ port: number }>(`/api/port/free?from=${from}`)
  }
}

export const instancesApi: InstancesApi = new InstancesApiClient()
