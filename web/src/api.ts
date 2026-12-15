import type { FormValues, InstanceView, SystemInfo } from './types'

// 同源部署时为空；把前端放到别的域时用 VITE_API_BASE 指向后端
const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? ''

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  })
  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `HTTP ${res.status}`
    throw new Error(message)
  }
  return data as T
}

export const api = {
  system: () => request<SystemInfo>('/api/system'),
  list: () => request<InstanceView[]>('/api/instances'),
  create: (body: FormValues) =>
    request<InstanceView>('/api/instances', { method: 'POST', body: JSON.stringify(body) }),
  update: (id: string, body: Partial<FormValues>) =>
    request<InstanceView>(`/api/instances/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  remove: (id: string) => request<{ ok: true }>(`/api/instances/${id}`, { method: 'DELETE' }),
  start: (id: string) => request<InstanceView>(`/api/instances/${id}/start`, { method: 'POST' }),
  stop: (id: string) => request<InstanceView>(`/api/instances/${id}/stop`, { method: 'POST' }),
  logs: (id: string, lines = 300) =>
    request<{ path: string; content: string; exists: boolean }>(`/api/instances/${id}/logs?lines=${lines}`),
  freePort: (from: number) => request<{ port: number }>(`/api/port/free?from=${from}`),
}
