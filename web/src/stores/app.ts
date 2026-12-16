import { createSignal } from 'solid-js'

import type { InstanceView, SystemInfo } from '@/types'

import { instancesApi } from '@/api/instances'
import { systemApi } from '@/api/system'

const POLL_MS = 3000

const [system, setSystem] = createSignal<SystemInfo | null>(null)
const [instances, setInstances] = createSignal<InstanceView[]>([])
/** 首次加载中（后端数据还没回来），页面据此显示加载态而不是空列表 */
const [loading, setLoading] = createSignal(true)
const [error, setError] = createSignal<string | null>(null)

let started = false
let timer: number | undefined
let inFlight: Promise<void> | null = null

async function doRefresh(): Promise<void> {
  try {
    const [sys, list] = await Promise.all([systemApi.system(), instancesApi.list()])
    setSystem(sys)
    setInstances(list)
    setError(null)
  } catch (err) {
    setError((err as Error).message)
  } finally {
    setLoading(false)
  }
}

/** 全局刷新系统信息与实例列表；并发调用合并为一次请求 */
export function refreshAppData(): Promise<void> {
  if (inFlight) return inFlight
  inFlight = doRefresh().finally(() => {
    inFlight = null
  })
  return inFlight
}

/** App 根层调用一次，页面切换不中断轮询 */
export function startAppStore(): void {
  if (started) return
  started = true
  void refreshAppData()
  timer = window.setInterval(() => void refreshAppData(), POLL_MS)
}

export function stopAppStore(): void {
  if (timer !== undefined) window.clearInterval(timer)
  timer = undefined
  started = false
}

export const appStore = {
  system,
  instances,
  loading,
  error,
  refresh: refreshAppData,
  clearError: () => setError(null),
}
