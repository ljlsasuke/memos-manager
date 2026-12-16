import { createEffect, createSignal } from 'solid-js'

import type { FlomoJob, FlomoPreview } from '@/types'

import { flomoApi } from '@/api/flomo'
import { appStore } from '@/stores/app'
import { toast } from '@/stores/toast'

const JOB_POLL_MS = 500

const [preview, setPreview] = createSignal<FlomoPreview | null>(null)
const [uploading, setUploading] = createSignal(false)
const [selectedId, setSelectedId] = createSignal('')
const [hasToken, setHasToken] = createSignal(false)
const [token, setToken] = createSignal('')
const [rememberToken, setRememberToken] = createSignal(true)
const [skipDuplicates, setSkipDuplicates] = createSignal(true)
const [timezoneOffset, setTimezoneOffset] = createSignal(-new Date().getTimezoneOffset())
/** 正在提交导入请求（从确认到拿到 jobId 之间） */
const [starting, setStarting] = createSignal(false)
/** 已发出取消请求、等后端确认的过渡态：按钮禁用 + 状态列显示「取消中」 */
const [cancelling, setCancelling] = createSignal(false)
const [job, setJob] = createSignal<FlomoJob | null>(null)
const [error, setError] = createSignal<string | null>(null)
/** 当前跟踪的任务 id：非 null 表示有导入任务属于这个界面（提交中/运行中/刚结束待确认） */
const [activeJobId, setActiveJobId] = createSignal<string | null>(null)
/** 导入向导弹窗是否展开；收起时由右侧胶囊展示进度 */
const [expanded, setExpanded] = createSignal(false)

let initialized = false
let pollGeneration = 0

function checkToken(id: string): void {
  if (!id) {
    setHasToken(false)
    return
  }
  void flomoApi
    .tokenStatus(id)
    .then((res) => {
      if (selectedId() === id) setHasToken(res.hasToken)
      return undefined
    })
    .catch(() => {
      if (selectedId() === id) setHasToken(false)
    })
}

export function selectFlomoInstance(id: string): void {
  setSelectedId(id)
  setToken('')
  setHasToken(false)
  checkToken(id)
}

function notifyJobFinished(finished: FlomoJob): void {
  if (finished.status === 'done') {
    const detail = `成功 ${finished.created} 条，跳过 ${finished.skipped} 条${finished.failed > 0 ? `，失败 ${finished.failed} 条` : ''}`
    toast.success('导入完成', detail)
  } else if (finished.status === 'failed') {
    toast.error('导入失败', finished.errors[0]?.message)
  } else {
    toast.success('已取消导入')
  }
}

const pollJob = async (jobId: string): Promise<void> => {
  const generation = ++pollGeneration
  while (true) {
    try {
      const current = await flomoApi.job(jobId)
      if (generation !== pollGeneration) return
      setJob(current)
      if (current.status !== 'running') {
        if (current.created > 0) void appStore.refresh()
        // 弹窗收起时结果不留在界面上，用通知告知；展开时保留在弹窗里等用户确认
        if (!expanded()) {
          notifyJobFinished(current)
          setCancelling(false)
          setJob(null)
          setActiveJobId(null)
        }
        return
      }
    } catch (err) {
      if (generation !== pollGeneration) return
      setError((err as Error).message)
      // 轮询中断后 job 会停在最后一次快照（可能仍是 running），
      // 这里同步复位取消中状态，避免按钮永久禁用
      setCancelling(false)
      return
    }
    await new Promise((resolve) => setTimeout(resolve, JOB_POLL_MS))
  }
}

/** 恢复后端最近一次导入任务（切路由/刷新页面后重新接上状态） */
export function initFlomoStore(): void {
  if (initialized) return
  initialized = true
  void flomoApi
    .currentJob()
    .then((current) => {
      if (!current) return undefined
      if (current.instanceId) {
        setSelectedId(current.instanceId)
        checkToken(current.instanceId)
      }
      // 只有仍在运行的任务才接续到界面（收起态胶囊）；已结束的任务不回显到弹窗
      if (current.status === 'running') {
        setActiveJobId(current.id)
        setJob(current)
        setExpanded(false)
        void pollJob(current.id)
      }
      return undefined
    })
    .catch(() => undefined)
}

/** 目标实例默认选择：优先运行中，其次第一个 */
export function ensureDefaultFlomoInstance(): void {
  if (selectedId() || job()?.status === 'running') return
  const list = appStore.instances()
  if (!list.length) return
  selectFlomoInstance((list.find((item) => item.healthy) ?? list[0]!).id)
}

/** 导入进行中（提交请求/任务运行/等待结果确认） */
function isActive(): boolean {
  return starting() || activeJobId() !== null
}

/** 选择导出文件：打开弹窗并进入解析阶段 */
export async function openFlomoImport(file: File): Promise<void> {
  pollGeneration++
  setError(null)
  setCancelling(false)
  setPreview(null)
  setJob(null)
  setActiveJobId(null)
  setExpanded(true)
  setUploading(true)
  try {
    setPreview(await flomoApi.uploadPreview(file))
  } catch (err) {
    toast.error((err as Error).message)
    setExpanded(false)
  } finally {
    setUploading(false)
  }
}

export function expandFlomoImport(): void {
  setExpanded(true)
}

export function collapseFlomoImport(): void {
  setExpanded(false)
}

/** 丢弃当前导入界面状态（取消预览、关闭结果） */
export function discardFlomoImport(): void {
  pollGeneration++
  setExpanded(false)
  setPreview(null)
  setJob(null)
  setActiveJobId(null)
  setError(null)
  setCancelling(false)
  setToken('')
}

export async function startFlomoImport(): Promise<void> {
  const currentPreview = preview()
  const inst = appStore.instances().find((item) => item.id === selectedId())
  if (!currentPreview || !inst) return
  const rawToken = token().trim()
  if (!rawToken && !hasToken()) {
    toast.error('请先填写 Memos Access Token')
    return
  }
  setError(null)
  setCancelling(false)
  setStarting(true)
  try {
    const { jobId } = await flomoApi.startImport({
      sessionId: currentPreview.sessionId,
      instanceId: inst.id,
      ...(rawToken ? { token: rawToken } : {}),
      rememberToken: rememberToken(),
      timezoneOffsetMinutes: timezoneOffset(),
      skipDuplicates: skipDuplicates(),
    })
    if (rawToken && rememberToken()) setHasToken(true)
    // 确认导入后丢弃预览与表单状态：进度视图只依赖任务本身
    setPreview(null)
    setToken('')
    setActiveJobId(jobId)
    void pollJob(jobId)
  } catch (err) {
    toast.error((err as Error).message)
  } finally {
    setStarting(false)
  }
}

export async function cancelFlomoImport(): Promise<void> {
  const current = job()
  if (!current || current.status !== 'running') return
  setCancelling(true)
  try {
    await flomoApi.cancelJob(current.id)
    toast.success('已请求取消，正在停止当前笔记…')
    // cancelling 保持 true，等 job 状态离开 running（见下方 effect）再复位
  } catch (err) {
    toast.error((err as Error).message)
    setCancelling(false)
  }
}

// 任务结束（含被取消）后复位取消中状态，避免按钮永久禁用
createEffect(
  () => job()?.status,
  (status) => {
    if (status !== 'running') setCancelling(false)
  },
)

export const flomoImportStore = {
  preview,
  uploading,
  selectedId,
  hasToken,
  token,
  rememberToken,
  skipDuplicates,
  timezoneOffset,
  starting,
  cancelling,
  job,
  error,
  expanded,
  isActive,
  setToken,
  setRememberToken,
  setSkipDuplicates,
  setTimezoneOffset,
  clearError: () => setError(null),
  reportError: (message: string) => setError(message),
  init: initFlomoStore,
  ensureDefaultInstance: ensureDefaultFlomoInstance,
  selectInstance: selectFlomoInstance,
  openFile: openFlomoImport,
  startImport: startFlomoImport,
  cancelImport: cancelFlomoImport,
  expand: expandFlomoImport,
  collapse: collapseFlomoImport,
  discard: discardFlomoImport,
}
