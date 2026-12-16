import { createStore, createSignal, reconcile } from 'solid-js'

import type { InstanceView, SystemInfo } from '@/types'

import { instancesApi } from '@/api/instances'
import { systemApi } from '@/api/system'

const POLL_MS = 3000

const [system, setSystem] = createSignal<SystemInfo | null>(null)
/** 实例列表用 store + 按 id reconcile：轮询合并时未变的行保持节点引用，避免下游 <For> 全量重建（曾导致导入页下拉框选中态丢失） */
const [instanceList, setInstanceList] = createStore<InstanceView[]>([])
const instances = () => instanceList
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
    // 按 id 就地合并：内容没变的实例保持同一节点，真正变化的字段细粒度更新
    setInstanceList((s) => {
      reconcile(list, 'id')(s)
    })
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
