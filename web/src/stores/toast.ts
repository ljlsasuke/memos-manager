import { createSignal } from 'solid-js'

export type ToastKind = 'success' | 'error'

export interface ToastItem {
  id: number
  kind: ToastKind
  message: string
  /** 可选正文（弱化色、常规字重），如需补充说明时使用 */
  detail?: string
  dismiss(): void
}

const [toasts, setToasts] = createSignal<ToastItem[]>([])

export { toasts }

let nextId = 1
const timers = new Map<number, number>()

/** 持续时间：成功短一些，错误给用户时间看清 */
const DURATION: Record<ToastKind, number> = { success: 2500, error: 5000 }

function dismiss(id: number): void {
  const timer = timers.get(id)
  if (timer !== undefined) {
    window.clearTimeout(timer)
    timers.delete(id)
  }
  setToasts((prev) => prev.filter((item) => item.id !== id))
}

function push(kind: ToastKind, message: string, detail?: string): void {
  const id = nextId++
  setToasts((prev) => [...prev, { id, kind, message, detail, dismiss: () => dismiss(id) }])
  timers.set(
    id,
    window.setTimeout(() => dismiss(id), DURATION[kind]),
  )
}

/** 全局通知：一次性操作结果（成功/失败），自动消失、可手动关闭 */
export const toast = {
  success: (message: string, detail?: string) => push('success', message, detail),
  error: (message: string, detail?: string) => push('error', message, detail),
}
